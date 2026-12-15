/**
 * Our podcast's episodes as GET /podcast/episodes and /podcast/episodes/:slug send them (backend docs/podcast-api.md),
 * newest first. Fictional: made-up topics, no real people. 25 of them, so the list has two pages of 20.
 */
const TOPICS = [
  ["o-orcamento-na-reta-final", "O Orçamento na reta final, explicado"],
  ["a-semana-no-parlamento-comeca-com-a-saude", "A semana no Parlamento começa com a saúde"],
  ["o-que-o-governo-aprovou-em-conselho-de-ministros", "O que o Governo aprovou em Conselho de Ministros"],
  ["as-contas-das-camaras-em-debate", "Autarquias: as contas das câmaras em debate"],
  ["a-habitacao-volta-ao-plenario", "A habitação volta ao plenário"],
] as const;

const CHIPS = [
  { slug: "orcamento", label: "Orçamento" },
  { slug: "saude", label: "Saúde" },
  { slug: "governo", label: "Governo" },
  { slug: "autarquias", label: "Autarquias" },
  { slug: "habitacao", label: "Habitação" },
];

const MONTHS = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

export type MockPodcastEpisode = {
  slug: string;
  url: string;
  title: string;
  summary: string;
  publishedAt: string;
  durationSeconds: number | null;
  episodeNumber: number | null;
  imageUrl: string | null;
  audioUrl: string;
  audioBytes: number | null;
  aiGenerated: boolean;
  syntheticVoice: boolean;
  humanReviewed: boolean;
  descriptionHtml: string;
  // Asked of the backend (round 2, docs/api-handoff.md); shapes as asked.
  parties: { slug: string; acronym: string; name: string }[];
  topics: { slug: string; label: string }[];
  chapters: { start: number; title: string }[];
  scriptHtml: string | null;
  related: { kind: "editorial"; slug: string; title: string; excerpt: string; readingMinutes: number } | null;
};

export const podcastEpisodes: MockPodcastEpisode[] = Array.from({ length: 25 }, (_, index) => {
  // Weekdays going back from Monday 14 Dec 2026: 14, 11, 10, 9, 8, 7, 4…
  const date = new Date(Date.UTC(2026, 11, 14));
  for (let step = 0; step < index; step++) {
    do date.setUTCDate(date.getUTCDate() - 1);
    while (date.getUTCDay() === 0 || date.getUTCDay() === 6);
  }
  const day = date.toISOString().slice(0, 10);
  const [topic, subject] = TOPICS[index % TOPICS.length]!;
  const slug = `${day}-${topic}`;
  const number = 25 - index;
  return {
    slug,
    url: `https://politicando.pt/podcast/${slug}`,
    title: `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} · ${subject}`,
    summary: `${subject}. Um resumo do dia anterior na política: o que se votou, o que decidiu o Governo e o que disseram os partidos.`,
    publishedAt: `${day}T07:00:00.000Z`,
    durationSeconds: index === 3 ? null : 360 + index * 17,
    episodeNumber: number,
    imageUrl: index % 2 === 0 ? "https://cdn.politicando.pt/img/0000000000000000.webp" : null,
    audioUrl: `https://cdn.politicando.pt/podcast/episodes/0000-${number}.mp3`,
    audioBytes: 5_800_000 + index * 1000,
    aiGenerated: true,
    syntheticVoice: true,
    humanReviewed: false,
    // Show notes with their sources; one tries a script and a script link, which must not survive.
    descriptionHtml:
      `<p>${subject}. Neste episódio: o que se votou ontem no Parlamento e o que vem a seguir.</p>` +
      `<p><strong>Fontes</strong></p><ul>` +
      `<li><a href="https://www.parlamento.pt/">Assembleia da República</a></li>` +
      `<li><a href="https://www.portugal.gov.pt/">Governo de Portugal</a></li></ul>` +
      (index === 0 ? `<p>Nota<script>alert(1)</script> <a href="javascript:alert(1)">ligação estranha</a></p>` : ""),
    parties:
      index % 3 === 2
        ? []
        : [
            { slug: "ps", acronym: "PS", name: "Partido Socialista" },
            ...(index % 2 === 0 ? [{ slug: "chega", acronym: "CH", name: "CHEGA" }] : []),
          ],
    topics: [CHIPS[index % CHIPS.length]!],
    // The newest has chapters; the rest none, as before the API sends them.
    chapters:
      index === 0
        ? [
            { start: 0, title: "Abertura e o dia no Parlamento" },
            { start: 70, title: "Reações à reforma da Educação" },
            { start: 135, title: "Protestos pela habitação" },
            { start: 185, title: "Uma lei promulgada" },
            { start: 240, title: "Cinquenta anos do poder local" },
          ]
        : [],
    scriptHtml: index === 0 ? "<p>Bom dia. Este é o resumo de ontem na política.</p><p>Começamos no Parlamento.</p>" : null,
    related:
      index === 0
        ? {
            kind: "editorial",
            slug: "o-que-muda-no-orcamento",
            title: "Orçamento do Estado: o que muda?",
            excerpt: "As contas do próximo ano, explicadas.",
            readingMinutes: 4,
          }
        : null,
  };
});

/** As in the list: every field but the show notes. */
type Listed = Omit<MockPodcastEpisode, "descriptionHtml" | "scriptHtml" | "related">;
export const listedEpisode = (episode: MockPodcastEpisode): Listed => {
  const listed: Partial<MockPodcastEpisode> = { ...episode };
  delete listed.descriptionHtml;
  delete listed.scriptHtml;
  delete listed.related;
  return listed as Listed;
};
