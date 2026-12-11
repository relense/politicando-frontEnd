import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/client";
import {
  accountErrorMessage,
  changeReaderPassword,
  changeUsername,
  deleteReader,
  finishGoogle,
  googleErrorMessage,
  startGoogle,
  userSchema,
} from "@/lib/api/account";

/*
 * "Entrar com Google" (backend docs/accounts-api.md, section "Entrar com Google"), and what it changes on the account:
 * a random username to change, no password until one is set, and deleting by typing the username.
 */

const sent: { path: string; method: string; body: unknown }[] = [];
const user = {
  id: 512,
  username: "leitor_482913",
  createdAt: "2026-12-10T20:31:07.000Z",
  email: "leitora@exemplo.pt",
  emailConfirmed: true,
  askForEmail: false,
  newsletter: "none",
  hasPassword: false,
  google: true,
};

const record = async (request: Request) => {
  const url = new URL(request.url);
  sent.push({ path: url.pathname, method: request.method, body: await request.json().catch(() => undefined) });
};

const server = setupServer(
  http.post("*/api/v2/auth/google/start", async ({ request }) => {
    await record(request);
    return HttpResponse.json({ url: "https://accounts.google.com/o/oauth2/v2/auth?state=abc" });
  }),
  http.post("*/api/v2/auth/google/callback", async ({ request }) => {
    await record(request);
    return HttpResponse.json({ user, created: true, returnTo: "/orcamento/2027" });
  }),
  http.patch("*/api/v2/me/username", async ({ request }) => {
    await record(request);
    return HttpResponse.json({ ...user, username: "leitora_nova" });
  }),
  http.put("*/api/v2/me/password", async ({ request }) => {
    await record(request);
    return new HttpResponse(null, { status: 204 });
  }),
  http.delete("*/api/v2/me", async ({ request }) => {
    await record(request);
    return new HttpResponse(null, { status: 204 });
  }),
);
beforeAll(() => server.listen());
afterEach(() => {
  server.resetHandlers();
  sent.length = 0;
});
afterAll(() => server.close());

describe("the account's way in", () => {
  it("reads an older API's user as one with a password and no Google", () => {
    expect(userSchema.parse({ id: 1, username: "leitora", createdAt: "x" })).toMatchObject({ hasPassword: true, google: false });
  });

  it("reads an account made with Google, without a password", () => {
    expect(userSchema.parse(user)).toMatchObject({ hasPassword: false, google: true });
  });
});

describe("starting the Google login", () => {
  it("asks for Google's address with the page to come back to", async () => {
    await expect(startGoogle("/orcamento/2027")).resolves.toBe("https://accounts.google.com/o/oauth2/v2/auth?state=abc");
    expect(sent).toEqual([{ path: "/api/v2/auth/google/start", method: "POST", body: { returnTo: "/orcamento/2027" } }]);
  });

  it("sends only a path on this site as the way back", async () => {
    await startGoogle("https://elsewhere.example/x");
    expect(sent[0]!.body).toEqual({ returnTo: "/" });
  });

  it("refuses an address that isn't a web page", async () => {
    server.use(http.post("*/api/v2/auth/google/start", () => HttpResponse.json({ url: "javascript:alert(1)" })));
    await expect(startGoogle("/")).rejects.toBeInstanceOf(ApiError);
  });

  it("passes on Google being unavailable", async () => {
    server.use(
      http.post("*/api/v2/auth/google/start", () =>
        HttpResponse.json({ error: { code: "google_unavailable", message: "Not set up" } }, { status: 503 }),
      ),
    );
    await expect(startGoogle("/")).rejects.toMatchObject({ status: 503, code: "google_unavailable" });
  });
});

describe("coming back from Google", () => {
  it("posts the code and state once and reads the account, whether it's new, and where to go", async () => {
    await expect(finishGoogle("c0de", "st4te")).resolves.toMatchObject({
      user: { username: "leitor_482913", hasPassword: false },
      created: true,
      returnTo: "/orcamento/2027",
    });
    expect(sent).toEqual([{ path: "/api/v2/auth/google/callback", method: "POST", body: { code: "c0de", state: "st4te" } }]);
  });

  it("goes to the front page without a way back, or with one off the site", async () => {
    for (const returnTo of [null, "//elsewhere.example", undefined]) {
      server.use(http.post("*/api/v2/auth/google/callback", () => HttpResponse.json({ user, created: false, returnTo })));
      await expect(finishGoogle("c", "s")).resolves.toMatchObject({ created: false, returnTo: "/" });
    }
  });

  it("words each failure as the doc says", () => {
    const error = (code: string, status = 400) => new ApiError("x", status, code);
    expect(googleErrorMessage(error("google_failed"))).toBe("O início de sessão com Google expirou. Tenta outra vez.");
    expect(googleErrorMessage(error("google_email_unverified"))).toBe("Esta conta Google não tem um email confirmado.");
    expect(googleErrorMessage(error("google_unavailable", 503))).toBe(
      "O início de sessão com Google não está disponível. Tenta mais tarde ou entra com o teu nome de utilizador.",
    );
    expect(googleErrorMessage(error("account_banned", 403))).toMatch(/banida pela moderação/);
    expect(googleErrorMessage(error("account_suspended", 403))).toMatch(/suspensa pela moderação/);
    expect(googleErrorMessage(new ApiError("down"))).toBe("Não foi possível. Tenta outra vez.");
  });
});

describe("the account without a password", () => {
  it("changes the username", async () => {
    await expect(changeUsername("leitora_nova")).resolves.toMatchObject({ username: "leitora_nova" });
    expect(sent).toEqual([{ path: "/api/v2/me/username", method: "PATCH", body: { username: "leitora_nova" } }]);
  });

  it("sets a first password without the current one", async () => {
    await changeReaderPassword(null, "uma-frase-longa");
    await changeReaderPassword("antiga-123", "uma-frase-longa");
    expect(sent.map((item) => item.body)).toEqual([{ new: "uma-frase-longa" }, { current: "antiga-123", new: "uma-frase-longa" }]);
  });

  it("deletes with the username, or with the password", async () => {
    await deleteReader({ username: "leitor_482913" });
    await deleteReader({ password: "palavra-passe" });
    expect(sent.map((item) => item.body)).toEqual([{ username: "leitor_482913" }, { password: "palavra-passe" }]);
  });

  it("words a typed username that doesn't match", () => {
    expect(accountErrorMessage(new ApiError("x", 400, "confirmation_mismatch"))).toBe("O nome não é igual ao da tua conta.");
  });
});
