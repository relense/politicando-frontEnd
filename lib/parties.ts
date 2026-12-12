import type { ArticleParty, Party, PartyStanding } from "@/lib/types";

/** Logos by party slug. Parties missing here get a neutral badge, never another party's logo. */
const PARTY_LOGOS: Record<string, string> = {
  ps: "ps_logo.png",
  psd: "psd_logo.png",
  be: "be_logo.png",
  "cds-pp": "cds_logo.png",
  pcp: "pcp_logo.png",
  pev: "pev_logo.png",
  pan: "pan_logo.png",
  jpp: "jpp_logo.png",
  ppm: "ppm_logo.png",
  ptp: "ptp_logo.png",
  mpt: "mpt_logo.png",
  livre: "l_logo.png",
  nc: "nc_logo.png",
  "pctp-mrpp": "pctp_logo.png",
  mas: "mas_logo.png",
  il: "il_logo.png",
  atua: "atua_logo.png",
  adn: "adn_logo.png",
  chega: "chega_logo.png",
  "nova-direita": "nova-direita_logo.png",
  pls: "pls_logo.png",
  rir: "rir_logo.png",
  tu: "tu_logo.png",
  volt: "volt_logo.png",
};

/** Old URLs that match neither the current slug nor the current acronym. */
const LEGACY_SLUGS: Record<string, string> = { pctp: "pctp-mrpp" };

export function getPartyLogo(slug: string): string | undefined {
  return PARTY_LOGOS[slug];
}

export function partyPath(slug: string): string {
  return `/partido/${encodeURIComponent(slug)}`;
}

/** Accepts the slug, plus the lowercase acronyms that the old site used in its URLs. */
export function findPartyByParam<T extends ArticleParty>(parties: T[], param: string): T | undefined {
  let decoded: string;
  try {
    decoded = decodeURIComponent(param).toLowerCase();
  } catch {
    return undefined;
  }
  const slug = LEGACY_SLUGS[decoded] ?? decoded;
  return parties.find((party) => party.slug === slug) ?? parties.find((party) => party.acronym.toLowerCase() === decoded);
}

export type PartyOrder = "name" | "votes";

/**
 * Parties by name (as they come), or by weight: seats in Parliament first, then votes in the latest legislativas.
 * Parties with neither keep their alphabetical order at the end.
 */
export function sortParties(parties: readonly Party[], standings: Readonly<Record<string, PartyStanding>>, order: PartyOrder): Party[] {
  if (order === "name") return [...parties];
  const weight = (party: Party) => standings[party.slug] ?? { seats: 0, votes: 0 };
  return [...parties].sort((a, b) => weight(b).seats - weight(a).seats || weight(b).votes - weight(a).votes);
}

/** Names that take "da": "Notícias da Iniciativa Liberal", but "do Partido Socialista", "do Livre". */
const FEMININE = /^(Alternativa|Iniciativa|Nova|Aliança|Coligação|Frente|Esquerda)\b/i;

/** "do" or "da" before a party's name. */
export const ofParty = (name: string) => (FEMININE.test(name.trim()) ? "da" : "do");

/**
 * How a party's lists at the latest legislativas are named next to their votes. The AD ran under two names in 2025, with
 * PPM in the Açores, worded as the owner decided; any other lists by their own names.
 */
const LIST_LABELS: Record<string, string> = {
  "PPD/PSD.CDS-PP + PPD/PSD.CDS-PP.PPM": "AD (PPD/PSD.CDS-PP + lista dos Açores)",
};
export function electionListsLabel(lists: { list: string }[]): string {
  const names = lists.map((item) => item.list).join(" + ");
  return LIST_LABELS[names] ?? names;
}
