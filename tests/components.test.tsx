import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ArticleCard } from "@/components/ArticleCard";
import { ArticleDetail } from "@/components/ArticleDetail";
import { CommentSection } from "@/components/CommentSection";
import { mapArticle } from "@/lib/api/mappers";
import type { ApiArticle } from "@/lib/api/schemas";
import { API, handlers } from "@/mocks/handlers";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt, "aria-hidden": hidden }: { src: string; alt: string; "aria-hidden"?: boolean | "true" }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} aria-hidden={hidden} />
  ),
}));

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const withQuery = (ui: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })}>{ui}</QueryClientProvider>,
  );

const article = (overrides: Partial<ApiArticle> = {}) =>
  mapArticle({
    id: 1,
    title: "T",
    url: "https://rtp.pt/a",
    source: "rtp.pt",
    imageUrl: null,
    publishedAt: "2026-10-30T12:00:00.000Z",
    commentCount: 0,
    parties: [],
    excerpt: "",
    ...overrides,
  });

// Backend docs/archive.md and lib/archive.ts: the original, or its archived copy when it's gone.
describe("ArticleCard with web archive copies", () => {
  const copies = {
    arquivoPt: "https://arquivo.pt/wayback/20261020120000/https://rtp.pt/a",
    wayback: "https://web.archive.org/web/20261020120000/https://rtp.pt/a",
    archivedAt: "2026-10-20T12:00:00Z",
    checkedAt: "2026-12-01T09:00:00Z",
  };
  const outletLinks = () => screen.getAllByRole("link").filter((link) => !link.getAttribute("href")?.startsWith("/"));

  it("no archive, ok or redirected: the original, nothing added", () => {
    for (const archive of [null, { status: "ok" as const, ...copies }, { status: "redirected" as const, ...copies }]) {
      const { unmount } = render(<ArticleCard article={article({ archive })} />);
      expect(outletLinks().map((link) => link.getAttribute("href"))).toEqual(["https://rtp.pt/a", "https://rtp.pt/a"]);
      expect(screen.queryByText(/arquivo/)).toBeNull();
      unmount();
    }
  });

  it("gone: both links open the copy (Arquivo.pt for a .pt site), marked as archived", () => {
    render(<ArticleCard article={article({ archive: { status: "broken", ...copies } })} />);
    for (const link of outletLinks()) {
      expect(link).toHaveAttribute("href", copies.arquivoPt);
      expect(link).toHaveAttribute("rel", "nofollow noopener noreferrer");
    }
    const note = screen.getByText("(arquivo · 20 out 2026)");
    expect(note).toHaveAttribute("title", "O link original deixou de funcionar; esta é uma cópia guardada a 20 de outubro de 2026");
  });

  it("gone and never archived: no link to the outlet, and says so", () => {
    render(<ArticleCard article={article({ archive: { status: "broken", ...copies, arquivoPt: null, wayback: null } })} />);
    expect(outletLinks()).toHaveLength(0);
    expect(screen.getByText("Indisponível em RTP")).toBeInTheDocument();
  });
});

describe("ArticleCard", () => {
  it("renders a hostile title as text, not HTML", () => {
    const { container } = render(<ArticleCard article={article({ title: "<script>alert(1)</script><b>x</b>" })} />);
    expect(container.querySelector("script, b")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("<script>alert(1)</script><b>x</b>");
  });

  it("does not crash without parties or text", () => {
    render(<ArticleCard article={article()} />);
    expect(screen.getByRole("heading")).toHaveTextContent("T");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("shows a neutral badge, not the PS logo, for an unknown party", () => {
    render(<ArticleCard article={article({ parties: [{ slug: "novo", acronym: "NOVO", name: "Novo" }] })} />);
    expect(screen.getByTestId("party-badge")).toHaveTextContent("NOV");
    expect(document.querySelector('img[src*="ps_logo"]')).toBeNull();
  });

  it("uses the slug for logos and links, and the acronym for the label", () => {
    render(<ArticleCard article={article({ parties: [{ slug: "livre", acronym: "L", name: "LIVRE" }] })} />);
    expect(screen.getByRole("link", { name: "L" })).toHaveAttribute("href", "/partido/livre");
    expect(document.querySelector('img[src*="l_logo"]')).not.toBeNull();
  });

  it("opens the source safely in a new tab", () => {
    render(<ArticleCard article={article()} />);
    // The outlet's name at the top and "Ler em RTP" at the bottom.
    for (const link of screen.getAllByRole("link", { name: /RTP/ })) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("shows the excerpt as the mapper left it, in lists and on the article page", () => {
    const short = "Um resumo curto da notícia.";
    const { unmount } = render(<ArticleCard article={article({ excerpt: short })} />);
    expect(screen.getByText(short)).toBeInTheDocument();
    unmount();
    render(<ArticleDetail article={article({ excerpt: short })} />);
    expect(screen.getByText(short)).toBeInTheDocument();
  });

  it("links clearly to the original on the article page", () => {
    render(<ArticleDetail article={article()} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("T");
    const link = screen.getByRole("link", { name: /Ler o artigo completo em RTP/ });
    expect(link).toHaveAttribute("href", "https://rtp.pt/a");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("hides the original link when the url is unsafe", () => {
    render(<ArticleDetail article={article({ url: "javascript:alert(1)" })} />);
    expect(screen.queryByRole("link", { name: /Ler o artigo/ })).toBeNull();
  });

  it("sends the image to our article page, keeping it out of the tab order", () => {
    render(<ArticleCard article={article({ id: 7, imageUrl: "https://rtp.pt/i.jpg" })} />);
    const image = document.querySelector('img[src="https://rtp.pt/i.jpg"]')!;
    // The headline as alt text for search engines, hidden from screen readers, which read the headline already.
    expect(image).toHaveAttribute("alt", article({}).title);
    expect(image).toHaveAttribute("aria-hidden", "true");
    const link = image.closest("a")!;
    expect(link).toHaveAttribute("href", "/article/7");
    expect(link).not.toHaveAttribute("target");
    expect(link).toHaveAttribute("tabindex", "-1");
  });

  it("shows the reads when the API counts them, and nothing otherwise", () => {
    const { rerender } = render(<ArticleCard article={article({ views: 1284 })} />);
    expect(screen.getByText(/^1\s284 leituras$/)).toBeInTheDocument();
    rerender(<ArticleCard article={article({ views: null })} />);
    expect(screen.queryByText(/leituras?$/)).toBeNull();
  });

  it("invites the first comment", () => {
    render(<ArticleCard article={article({ id: 7 })} />);
    expect(screen.getByRole("link", { name: "Comentar" })).toHaveAttribute("href", "/article/7#comentarios");
  });

  it("drops a javascript: source link", () => {
    render(<ArticleCard article={article({ source: "mau", url: "javascript:alert(1)" })} />);
    expect(screen.queryByRole("link", { name: /mau/ })).toBeNull();
  });
});

describe("comments", () => {
  const initial = [
    { id: 1, username: "ana", text: "Raiz", parentId: null, createdAt: null },
    { id: 2, username: null, text: "Filho", parentId: 1, createdAt: null },
  ];
  const openBox = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Junta-te à conversa…" }));

  // A page kept by a shared cache (the editorial post) has no comments in its HTML: they load in the browser.
  it("without comments from the page, loads them in the browser", async () => {
    withQuery(<CommentSection target="/editorial/o-que-muda-no-orcamento" />);
    expect(screen.queryByRole("region", { name: /Comentários/ })).toBeNull();
    expect(await screen.findByText("Bem explicado, obrigado.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Comentários/ })).toBeInTheDocument();
  });

  it("while the API doesn't answer, leaves the box out rather than showing an error", async () => {
    let asked = 0;
    server.use(
      http.get(`${API}/editorial/:slug/comments`, () => {
        asked += 1;
        return HttpResponse.json({ error: { code: "down", message: "down" } }, { status: 503 });
      }),
    );
    withQuery(<CommentSection target="/editorial/o-que-muda-no-orcamento" />);
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    expect(screen.queryByRole("region", { name: /Comentários/ })).toBeNull();
  });

  it("opens the comment box from a single line and closes it with Cancelar, like Reddit", async () => {
    const user = userEvent.setup();
    withQuery(<CommentSection target="/articles/57" initialComments={[]} />);
    expect(screen.queryByLabelText("Comentário")).toBeNull();
    await openBox(user);
    expect(screen.getByLabelText("Comentário")).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByLabelText("Comentário")).toBeNull();
  });

  it("without an account, asks to log in in place of Publicar, and keeps what was written", async () => {
    const user = userEvent.setup();
    withQuery(<CommentSection target="/articles/59" initialComments={[]} />);
    await openBox(user);
    await user.type(screen.getByLabelText("Comentário"), "Rascunho");
    expect(await screen.findByText("Falta só entrar.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publicar" })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Criar conta e publicar" })).toBeInTheDocument();
    expect(screen.getByText("✓ Rascunho guardado neste dispositivo")).toBeInTheDocument();
  });

  describe("with an account", () => {
    const posted: unknown[] = [];
    // A signed-in reader, and the API taking their comments (the session cookie isn't sent in these tests).
    const signedIn = () =>
      server.use(
        http.get(`${API}/me`, () => HttpResponse.json({ id: 1, username: "leitora", createdAt: "2026-01-01T00:00:00Z" })),
        http.post(`${API}/articles/:id/comments`, async ({ request }) => {
          const body = (await request.json()) as { body: string; parentId?: number | null; recaptchaToken?: unknown };
          posted.push(body);
          if (body.body.includes("ERRO-LIMITE"))
            return HttpResponse.json({ error: { code: "rate_limited", message: "rate_limited" } }, { status: 429 });
          return HttpResponse.json(
            {
              id: 900 + posted.length,
              articleId: 1,
              parentId: body.parentId ?? null,
              username: "leitora",
              parentUsername: null,
              body: body.body,
              createdAt: new Date().toISOString(),
              account: true,
            },
            { status: 201 },
          );
        }),
      );

    it("rejects an empty comment with a message, and needs no captcha or name", async () => {
      signedIn();
      const user = userEvent.setup();
      withQuery(<CommentSection target="/articles/100" initialComments={[]} />);
      await openBox(user);
      expect(await screen.findByText("leitora")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Publicar" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Escreve um comentário");
      await user.type(screen.getByLabelText("Comentário"), "   ");
      await user.click(screen.getByRole("button", { name: "Publicar" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Escreve um comentário");
      await user.type(screen.getByLabelText("Comentário"), "olá");
      expect(screen.queryByRole("checkbox")).toBeNull();
      expect(screen.queryByLabelText("Nome (opcional)")).toBeNull();
    });

    it("posts a comment without blanking the page, then closes the box", async () => {
      signedIn();
      const user = userEvent.setup();
      withQuery(<CommentSection target="/articles/50" initialComments={[]} />);
      await openBox(user);
      await screen.findByText("leitora");
      await user.type(screen.getByLabelText("Comentário"), "Novo comentário");
      await user.click(screen.getByRole("button", { name: "Publicar" }));

      expect(await screen.findByText("Novo comentário")).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByLabelText("Comentário")).toBeNull());
      expect(screen.getByRole("button", { name: "Junta-te à conversa…" })).toBeInTheDocument();
      expect(posted.at(-1)).toMatchObject({ body: "Novo comentário" });
      expect((posted.at(-1) as { recaptchaToken?: unknown }).recaptchaToken ?? null).toBeNull();
    });

    // The API counts the author's own like on a new comment (likes: 1); an older one answers 0 and nothing is pressed.
    it.each([
      [1, "true"],
      [0, "false"],
    ])("a new comment that comes back with %i likes shows the author's like pressed: %s", async (likes, pressed) => {
      signedIn();
      server.use(
        http.post(`${API}/articles/:id/comments`, async ({ request }) => {
          const body = (await request.json()) as { body: string };
          return HttpResponse.json(
            {
              id: 950 + likes,
              articleId: 1,
              parentId: null,
              username: "leitora",
              parentUsername: null,
              body: body.body,
              likes,
              createdAt: "2026-11-22T10:00:00.000Z",
            },
            { status: 201 },
          );
        }),
      );
      window.localStorage.removeItem("comment-likes");
      const user = userEvent.setup();
      withQuery(<CommentSection target="/articles/53" initialComments={[]} />);
      await openBox(user);
      await screen.findByText("leitora");
      await user.type(screen.getByLabelText("Comentário"), "Com o meu gosto");
      await user.click(screen.getByRole("button", { name: "Publicar" }));
      const like = await screen.findByRole("button", { name: /gostos no comentário de leitora/ });
      await waitFor(() => expect(like).toHaveAttribute("aria-pressed", pressed));
      expect(like).toHaveTextContent(String(likes));
    });

    it("removes the optimistic comment and keeps the text when the API fails", async () => {
      signedIn();
      server.use(http.post(`${API}/articles/:id/comments`, () => HttpResponse.json({}, { status: 500 })));
      const user = userEvent.setup();
      withQuery(<CommentSection target="/articles/51" initialComments={[]} />);
      await openBox(user);
      await screen.findByText("leitora");
      await user.type(screen.getByLabelText("Comentário"), "Vai falhar");
      await user.click(screen.getByRole("button", { name: "Publicar" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível publicar");
      expect(screen.getByLabelText("Comentário")).toHaveValue("Vai falhar");
      expect(screen.queryByRole("list")).toBeNull();
    });

    it("explains rate limiting using the API's error code", async () => {
      signedIn();
      const user = userEvent.setup();
      withQuery(<CommentSection target="/articles/54" initialComments={[]} />);
      await openBox(user);
      await screen.findByText("leitora");
      await user.type(screen.getByLabelText("Comentário"), "ERRO-LIMITE");
      await user.click(screen.getByRole("button", { name: "Publicar" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("depressa demais");
    });

    it("a reply leaves the main box as it was", async () => {
      signedIn();
      const user = userEvent.setup();
      withQuery(<CommentSection target="/articles/52" initialComments={initial} />);
      await openBox(user);
      await user.click(screen.getAllByRole("button", { name: "Responder" })[0]!);
      await screen.findAllByText("leitora");
      await user.type(screen.getByLabelText("Comentário"), "Principal");
      await user.type(screen.getByLabelText("Resposta"), "Resposta nova");
      const replyForm = screen.getByLabelText("Resposta").closest("form")!;
      await user.click(within(replyForm).getByRole("button", { name: "Publicar" }));

      await waitFor(() => expect(screen.queryByLabelText("Resposta")).toBeNull());
      expect(screen.getByLabelText("Comentário")).toHaveValue("Principal");
      expect(await screen.findByText("Resposta nova")).toBeInTheDocument();
    });
  });

  it("closes a reply form with Cancelar", async () => {
    const user = userEvent.setup();
    withQuery(<CommentSection target="/articles/56" initialComments={initial} />);
    await user.click(screen.getAllByRole("button", { name: "Responder" })[0]!);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByLabelText("Resposta")).toBeNull();
  });

  it("shows replies nested under their parent, with anonymous names and post numbers", async () => {
    const user = userEvent.setup();
    withQuery(<CommentSection target="/articles/53" initialComments={initial} />);

    const root = document.getElementById("comentario-1")!;
    const reply = within(root).getByText("Filho").closest<HTMLElement>("[id^=comentario-]")!;
    expect(reply.id).toBe("comentario-2");
    expect(within(reply).getByText("anon")).toBeInTheDocument();
    expect(within(reply).getByText("No.2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Recolher comentário de ana" }));
    expect(screen.queryByText("Raiz")).toBeNull();
    expect(screen.queryByText("Filho")).toBeNull();
    expect(screen.getByText("(1 resposta)")).toBeInTheDocument();
  });

  it("turns >>123 into a link with a preview, and strikes through posts that are not here", async () => {
    const user = userEvent.setup();
    const comments = [...initial, { id: 3, username: null, text: ">>1 concordo, >>999 não", parentId: null, createdAt: null }];
    withQuery(<CommentSection target="/articles/59" initialComments={comments} />);

    const post = document.getElementById("comentario-3")!;
    const mention = within(post).getByRole("link", { name: ">>1" });
    expect(mention).toHaveAttribute("href", "#comentario-1");
    expect(within(post).queryByRole("link", { name: ">>999" })).toBeNull();
    expect(within(post).getByText(">>999")).toHaveClass("line-through");

    await user.hover(mention);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Raiz");
  });

  it("lists the posts that answer a post, as 4chan backlinks", () => {
    const comments = [...initial, { id: 3, username: null, text: ">>1 concordo", parentId: null, createdAt: null }];
    withQuery(<CommentSection target="/articles/60" initialComments={comments} />);
    const root = document.getElementById("comentario-1")!;
    const backlinks = within(root).getByText("Respostas:").parentElement!;
    expect(
      within(backlinks)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([">>2", ">>3"]);
  });

  it("quotes a post into the comment box when its number is clicked", async () => {
    const user = userEvent.setup();
    withQuery(<CommentSection target="/articles/61" initialComments={initial} />);
    await user.click(screen.getByRole("button", { name: "No.2, citar este comentário" }));
    expect(screen.getByLabelText("Comentário")).toHaveValue(">>2\n");
    await user.click(screen.getAllByRole("button", { name: /Citar$/ })[0]!);
    expect(screen.getByLabelText("Comentário")).toHaveValue(">>2\n>>1\n");
  });

  it("sorts top-level comments by oldest or newest", async () => {
    const user = userEvent.setup();
    const comments = [...initial, { id: 3, username: "rui", text: "Outro", parentId: null, createdAt: null }];
    withQuery(<CommentSection target="/articles/62" initialComments={comments} />);
    const order = () => screen.getAllByRole("article").map((node) => node.id);
    expect(order()).toEqual(["comentario-1", "comentario-2", "comentario-3"]);
    await user.click(screen.getByRole("button", { name: "Mais recentes" }));
    expect(order()).toEqual(["comentario-3", "comentario-1", "comentario-2"]);
  });
});
