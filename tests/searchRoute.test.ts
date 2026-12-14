import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { GET } from "@/app/api/procurar/route";
import { handlers } from "@/mocks/handlers";

// The palette's requests: one section at a time, so the first results show as soon as they come.
const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const ask = (query: string) => GET(new Request(`http://localhost/api/procurar?${query}`));

describe("GET /api/procurar", () => {
  it("answers one section, without what only /procurar's «Ver mais pessoas» needs", async () => {
    const response = await ask("q=marta%20quintela&seccao=pessoas");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toMatch(/public/);
    const body = await response.json();
    expect(body.state).toBe("done");
    expect(body.groups.map((group: { key: string }) => group.key)).toEqual(["pessoas"]);
    expect(body.groups[0].people).toBeUndefined();
    expect(body.groups[0].hits).toContainEqual(expect.objectContaining({ href: "/autarcas/marta-quintela" }));
  });

  it("a section with nothing found answers no groups", async () => {
    const body = await (await ask("q=zzzqqqxx&seccao=sitios")).json();
    expect(body).toEqual({ state: "done", groups: [] });
  });

  it("«Mostrar mais» asks one section for more: up to 20 with limite, 5 without, a bad limite is the 5", async () => {
    const limits: string[] = [];
    const listen = ({ request }: { request: Request }) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/initiatives")) limits.push(url.searchParams.get("limit") ?? "");
    };
    server.events.on("request:start", listen);
    await ask("q=licen%C3%A7a&seccao=iniciativas");
    await ask("q=licen%C3%A7a&seccao=iniciativas&limite=20");
    await ask("q=licen%C3%A7a&seccao=iniciativas&limite=999");
    await ask("q=licen%C3%A7a&seccao=iniciativas&limite=abc");
    server.events.removeListener("request:start", listen);
    expect(limits).toEqual(["5", "20", "5", "5"]);
  });

  it("too short, or an unknown section, is refused", async () => {
    expect(await (await ask("q=a&seccao=sitios")).json()).toEqual({ state: "too_short" });
    expect((await ask("q=agueda&seccao=nada")).status).toBe(400);
    expect((await ask("q=agueda")).status).toBe(400);
  });
});
