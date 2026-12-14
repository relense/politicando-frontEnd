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
};

export const podcastEpisodes: MockPodcastEpisode[] = Array.from({ length: 25 }, (_, index) => {
  // Weekdays going back from 14 Dec 2026.
  const date = new Date(Date.UTC(2026, 11, 14 - index - 2 * Math.floor(index / 5)));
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
  };
});

/** As in the list: every field but the show notes. */
export const listedEpisode = (episode: MockPodcastEpisode): Omit<MockPodcastEpisode, "descriptionHtml"> => {
  const listed: Partial<MockPodcastEpisode> = { ...episode };
  delete listed.descriptionHtml;
  return listed as Omit<MockPodcastEpisode, "descriptionHtml">;
};
