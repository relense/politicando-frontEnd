import type { ApiEditorialDetailInput } from "@/lib/api/schemas";

/** Made-up posts by fictional authors for the mock API. One body tries raw HTML and a script link, which must show as text. */
export const editorialPosts: ApiEditorialDetailInput[] = [
  {
    id: 3,
    slug: "o-que-muda-no-orcamento",
    readingMinutes: 4,
    kind: "podcast",
    title: "Orçamento do Estado: o que muda?",
    subtitle: "Um episódio de vinte minutos sobre as contas do próximo ano.",
    authorName: "Clara Mendonça",
    coverImageUrl: null,
    media: {
      provider: "spotify",
      url: "https://open.spotify.com/episode/0000000000000000000000",
      embedUrl: "https://open.spotify.com/embed/episode/0000000000000000000000",
    },
    tags: ["orçamento"],
    featured: true,
    publishedAt: "2026-11-14T12:00:00.000Z",
    body: "## Neste episódio\n\nFalamos de **impostos**, *pensões* e do que muda para quem trabalha.\n\n- O IRS\n- As pensões\n- A habitação",
  },
  {
    id: 2,
    slug: "a-maioria-que-nao-existe",
    kind: "opinion",
    title: "A maioria que não existe",
    subtitle: null,
    authorName: "Tomás Varela",
    coverImageUrl: null,
    media: { provider: "evil", url: "https://evil.example/x", embedUrl: "https://evil.example/embed" },
    tags: ["parlamento"],
    featured: true,
    publishedAt: "2026-11-10T09:00:00.000Z",
    body: "Um parágrafo com <script>window.__xssPost=1</script> e [um link perigoso](javascript:alert(1)) e [um bom](https://www.parlamento.pt).\n\n> Uma citação.",
  },
  {
    id: 1,
    slug: "como-se-faz-uma-lei",
    kind: "article",
    title: "Como se faz uma lei",
    subtitle: "Da proposta à promulgação, passo a passo.",
    authorName: null,
    // e2e serves this address itself (the cover over its blurred backdrop); elsewhere it fails to load and hides.
    coverImageUrl: "https://example.com/capa-como-se-faz-uma-lei.png",
    media: null,
    tags: [],
    featured: false,
    publishedAt: "2026-11-01T09:00:00.000Z",
    body:
      "# Do início ao fim\n\n1. Alguém propõe\n2. O Parlamento discute\n3. O Presidente promulga\n\n## Fontes\n\n" +
      "- [Uma notícia que saiu do ar](https://www.exemplo.pt/fonte-retirada), exemplo.pt\n" +
      "- [Uma notícia que se perdeu](https://www.exemplo.pt/fonte-perdida), exemplo.pt\n" +
      "- [Uma notícia que continua lá](https://www.exemplo.pt/fonte-ativa), exemplo.pt",
    // Web archive copies of its links (backend docs/archive.md), keyed as written; one without anything yet is left out.
    links: {
      "https://www.exemplo.pt/fonte-retirada": {
        status: "broken",
        arquivoPt: "https://arquivo.pt/wayback/20261101090000/https://www.exemplo.pt/fonte-retirada",
        wayback: null,
        archivedAt: "2026-11-01T09:00:00Z",
        checkedAt: "2026-12-01T09:00:00Z",
      },
      "https://www.exemplo.pt/fonte-perdida": {
        status: "broken",
        arquivoPt: null,
        wayback: null,
        archivedAt: null,
        checkedAt: "2026-12-01T09:00:00Z",
      },
    },
  },
];
