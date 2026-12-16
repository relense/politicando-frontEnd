import type { ApiArticle, ApiComment, ApiParty } from "@/lib/api/schemas";

const party = (slug: string, acronym: string, name: string, website: string | null = null): ApiParty => ({ slug, acronym, name, website });

export const parties: ApiParty[] = [
  party("be", "B.E.", "Bloco de Esquerda", "https://www.bloco.org/"),
  party("chega", "CH", "CHEGA"),
  party("cds-pp", "CDS-PP", "CDS - Partido Popular", "https://www.cds.pt/"),
  party("il", "IL", "Iniciativa Liberal", "https://iniciativaliberal.pt/"),
  party("livre", "L", "LIVRE", "https://partidolivre.pt/"),
  party("pctp-mrpp", "PCTP/MRPP", "Partido Comunista dos Trabalhadores Portugueses"),
  party("ps", "PS", "Partido Socialista", "https://ps.pt/"),
  party("psd", "PSD", "Partido Social Democrata", "https://www.psd.pt/"),
];

const SOURCES = ["publico.pt", "observador.pt", "expresso.pt", "rtp.pt"];
const TAGS = [["ps"], ["psd"], ["ps", "psd"], ["be"], ["cds-pp"], ["il"], ["chega"]];
const tagged = (slugs: string[]) =>
  slugs.map((slug) => {
    const { acronym, name } = parties.find((item) => item.slug === slug)!;
    return { slug, acronym, name };
  });

/** Newest first, as the API returns them. */
export const articles: ApiArticle[] = Array.from({ length: 35 }, (_, index) => {
  const id = 100 - index;
  return {
    id,
    title: `Notícia de teste número ${id}: Parlamento debate o orçamento &amp; a saúde`,
    excerpt: `${`Este é o texto de exemplo da notícia ${id}. `.repeat(12).slice(0, 299)}…`,
    publishedAt: new Date(Date.UTC(2026, 9, 30, 12, 0) - index * 3_600_000).toISOString(),
    url: `https://example.com/noticia/${id}`,
    source: SOURCES[index % SOURCES.length]!,
    imageUrl: null,
    commentCount: id === 100 ? 3 : 0,
    views: id === 100 ? 1284 : (id * 37) % 250,
    // A spread of votes: article 98 is the most voted, 97 the most divided.
    upvotes: id === 98 ? 120 : id === 97 ? 40 : (id * 7) % 13,
    downvotes: id === 97 ? 38 : (id * 3) % 5,
    parties: tagged(TAGS[index % TAGS.length]!),
    // What the outlet marks it as (docs/articles-api.md): an opinion piece and a podcast among the news.
    kind: id === 93 ? "opinion" : id === 92 ? "podcast" : "news",
  };
});

// Hostile and sparse records the UI has to survive.
articles[1] = { ...articles[1]!, title: `<script>window.__xss = true</script>Título com código`, excerpt: "", parties: [] };

/** Web archive copies and checks (backend docs/archive.md): one of each case, on fictional links. */
const archived = (id: number, url: string, archive: NonNullable<ApiArticle["archive"]>) => {
  const index = articles.findIndex((item) => item.id === id);
  articles[index] = { ...articles[index]!, url, archive };
};
const WAYBACK = (url: string) => `https://web.archive.org/web/20261020120000/${url}`;
const ARQUIVO = (url: string) => `https://arquivo.pt/wayback/20261020120000/${url}`;
const CHECKED = { archivedAt: "2026-10-20T12:00:00Z", checkedAt: "2026-12-01T09:00:00Z" };
/** Still there, with copies. */
export const ARCHIVE_OK = 75;
/** Gone: a .pt site, copies in both archives (Arquivo.pt's is used). */
export const ARCHIVE_BROKEN_PT = 74;
/** Gone: another site, a Wayback Machine copy only. */
export const ARCHIVE_BROKEN_OTHER = 73;
/** Gone, and nothing was archived. */
export const ARCHIVE_GONE = 72;
/** Moved to another address. */
export const ARCHIVE_REDIRECTED = 71;
for (const [id, url, status, copies] of [
  [ARCHIVE_OK, "https://www.exemplo.pt/noticia/75", "ok", "both"],
  [ARCHIVE_BROKEN_PT, "https://www.exemplo.pt/noticia/74", "broken", "both"],
  [ARCHIVE_BROKEN_OTHER, "https://example.com/noticia/73", "broken", "wayback"],
  [ARCHIVE_GONE, "https://www.exemplo.pt/noticia/72", "broken", "none"],
  [ARCHIVE_REDIRECTED, "https://www.exemplo.pt/noticia/71", "redirected", "wayback"],
] as const) {
  archived(id, url, {
    status,
    arquivoPt: copies === "both" ? ARQUIVO(url) : null,
    wayback: copies === "none" ? null : WAYBACK(url),
    ...(copies === "none" ? { archivedAt: null, checkedAt: CHECKED.checkedAt } : CHECKED),
  });
}

export const comments: Record<number, ApiComment[]> = {
  100: [
    { id: 1, username: "maria", body: "Primeiro comentário.", parentId: null, createdAt: "2026-10-30T13:00:00.000Z" },
    { id: 2, username: null, body: "Uma resposta anónima.", parentId: 1, createdAt: "2026-10-30T14:00:00.000Z" },
    { id: 3, username: "joao", body: "Outro comentário principal.", parentId: null, createdAt: "2026-10-30T15:00:00.000Z" },
  ],
};
