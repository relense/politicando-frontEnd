import { decodeEntities as decode } from "#decode-entities";
import { isElectionType } from "@/lib/elections";
import type {
  Article,
  ArticleKind,
  Comment,
  Election,
  ElectionList,
  ElectionResult,
  ElectionType,
  ElectionTurnout,
  Place,
  DeputyDetail,
  DeputySummary,
  DeputyVotesPage,
  Government,
  GovernmentMember,
  GovernmentMemberDetail,
  ExplanationSource,
  Initiative,
  InitiativeDetail,
  PlainStage,
  PresidencyStatus,
  Parliament,
  Party,
  PartyLeader,
  PartyOverview,
  PartyStanding,
  GovernmentEndReason,
  GovernmentHistory,
  TimelineEvent,
  EditorialDetail,
  EditorialKind,
  EditorialPost,
  LinkArchive,
} from "@/lib/types";
import { newsExcerpt } from "@/lib/format";
import { NON_ATTACHED, NON_ATTACHED_GROUP } from "@/lib/parliament";
import { leaderSchema, partyElectionListSchema, positionDateSchema, type ApiLeader } from "./schemas";
import { sourceName } from "@/lib/sources";
import type {
  ApiArticle,
  ApiComment,
  ApiDeputyDetail,
  ApiDeputySummary,
  ApiDeputyVotesPage,
  ApiElectionResult,
  ApiElections,
  ApiGovernment,
  ApiGovernmentMember,
  ApiGovernmentMemberDetail,
  ApiInitiative,
  ApiInitiativeDetail,
  ApiParliament,
  ApiParty,
  ApiGovernmentHistory,
  ApiTimeline,
  ApiEditorialDetail,
  ApiEditorialPost,
  ApiLinkArchive,
} from "./schemas";

/** External URLs reach the page as href/src, so only http(s) may pass. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

/**
 * A path on this site, for a same-tab link. Browsers read a backslash as a slash and drop tabs and newlines, so
 * "/\\evil.pt" or "/\t/evil.pt" would become "//evil.pt", another site: anything with those is refused.
 */
export function isSitePath(value: string | null | undefined): value is string {
  return !!value && /^\/(?![/\\])/.test(value) && !/[\s\\\u0000-\u001f\u007f]/.test(value);
}

/** Some sources put markup in their summaries. Decoding first also catches encoded tags. */
function plainText(value: string): string {
  return decode(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function mapParty(party: ApiParty): Party {
  return { slug: party.slug, acronym: party.acronym, name: party.name, website: safeHttpUrl(party.website) };
}

function mapLeader(leader: ApiLeader): PartyLeader {
  const sinceSource = safeHttpUrl(leader.sinceSource);
  return {
    name: leader.name,
    title: leader.title ?? null,
    href: leader.deputyId
      ? `/deputados/${leader.deputyId}`
      : leader.governmentMemberId && /^[0-9a-f]{32}$/.test(leader.governmentMemberId)
        ? `/governo/${leader.governmentMemberId}`
        : null,
    since: leader.since ?? null,
    sinceSource,
    verified:
      leader.verifiedAt && leader.verifiedHow
        ? { at: leader.verifiedAt, how: leader.verifiedHow, source: safeHttpUrl(leader.verifiedSource) }
        : null,
    disputed: leader.disputed ? { note: leader.disputed.note, source: safeHttpUrl(leader.disputed.source) } : null,
  };
}

export function mapPartyOverview(party: ApiParty): PartyOverview {
  const leader = party.leader;
  return {
    ...mapParty(party),
    seats: party.assemblySeats ?? 0,
    lastElection: party.lastElection
      ? {
          id: party.lastElection.id,
          votes: party.lastElection.votes,
          validPct: party.lastElection.validPct ?? null,
          mandates: party.lastElection.mandates ?? null,
          coalition: party.lastElection.coalition,
        }
      : null,
    governmentMembers: party.governmentMembers ?? 0,
    leader: leader
      ? {
          ...mapLeader(leader),
          // One co-leader we can't read is dropped; the rest still show. They share the post, so they share its title
          // (parties-api.md): an API that leaves it out gets the leader's.
          coLeaders: (leader.coLeaders ?? []).flatMap((item) => {
            const parsed = leaderSchema.safeParse(item);
            return parsed.success ? [mapLeader({ ...parsed.data, title: parsed.data.title ?? leader.title })] : [];
          }),
        }
      : null,
  };
}

/** Seats now and votes in the latest legislativas, when the API sends them; null for a party with neither. */
export function mapPartyStanding(party: ApiParty): PartyStanding | null {
  const seats = party.assemblySeats ?? 0;
  const election = party.lastElection;
  if (seats === 0 && !election) return null;
  return {
    seats,
    votes: election?.votes ?? 0,
    // Unknown stays unknown: never shown as 0%.
    validPct: election?.validPct ?? null,
    coalition: election?.coalition ?? false,
    // One list we can't read is dropped; the rest still show.
    lists: (election?.byList ?? []).flatMap((item) => {
      const parsed = partyElectionListSchema.safeParse(item);
      return parsed.success ? [{ ...parsed.data, validPct: parsed.data.validPct ?? null, mandates: parsed.data.mandates ?? null }] : [];
    }),
    asOf: party.asOf ?? null,
  };
}

const ARTICLE_KINDS: Record<ArticleKind, string> = { news: "Notícia", opinion: "Opinião", podcast: "Podcast", newsletter: "Newsletter" };

/** The gray label under the outlet: what kind of article it is. */
export const articleKindLabel = (kind: ArticleKind | null | undefined): string | null => (kind ? ARTICLE_KINDS[kind] : null);

export function mapArticle(article: ApiArticle): Article {
  return {
    id: article.id,
    // Text comes from outside sources. Decode entities and always render as text, never as HTML.
    title: decode(article.title),
    excerpt: newsExcerpt(plainText(article.excerpt)),
    publishedAt: article.publishedAt,
    url: safeHttpUrl(article.url),
    source: sourceName(article.source),
    sourceDomain: article.source,
    imageUrl: safeHttpUrl(article.imageUrl),
    parties: article.parties,
    commentsCount: article.commentCount,
    views: typeof article.views === "number" ? article.views : null,
    votes:
      typeof article.upvotes === "number" && typeof article.downvotes === "number"
        ? { up: article.upvotes, down: article.downvotes }
        : null,
    initiatives: (article.initiatives ?? []).map((item) => ({ id: item.id, title: decode(item.title) })),
    storyId: article.storyId ?? null,
    kind: article.kind ?? null,
    people: (article.people ?? []).map((person) => ({ ...person, name: decode(person.name) })),
    archive: mapLinkArchive(article.archive),
  };
}

export function mapLinkArchive(archive: ApiLinkArchive): LinkArchive | null {
  if (!archive) return null;
  return {
    status: archive.status,
    arquivoPt: safeHttpUrl(archive.arquivoPt),
    wayback: safeHttpUrl(archive.wayback),
    archivedAt: archive.archivedAt ?? null,
    checkedAt: archive.checkedAt ?? null,
  };
}

export function mapComment(comment: ApiComment): Comment {
  return {
    id: comment.id,
    username: comment.username || null,
    text: comment.body,
    parentId: comment.parentId,
    createdAt: comment.createdAt,
    stance: comment.stance ?? null,
    ...(typeof comment.likes === "number" ? { likes: comment.likes } : {}),
  };
}

/** The Parliament's files link to documents over http://; its servers also answer on https. */
function secureUrl(value: string | null | undefined): string | null {
  const url = safeHttpUrl(value);
  return url?.startsWith("http://") ? `https://${url.slice("http://".length)}` : url;
}

export function mapDeputySummary(deputy: ApiDeputySummary): DeputySummary {
  return {
    id: deputy.id,
    name: deputy.name,
    group: deputy.group,
    partySlug: deputy.party,
    constituency: deputy.constituency,
    seat: deputy.seat ?? null,
    seatEstimated: deputy.seatEstimated ?? false,
    positions: deputy.positions.map(plainText).filter(Boolean),
    role: deputy.parliamentRole ?? null,
    photoUrl: secureUrl(deputy.photoUrl),
    gender: deputy.gender ?? null,
  };
}

/** The party a group without one stands for: the não inscritos, or (from an API we don't know yet) the group itself. */
const groupParty = (group: string) =>
  group === NON_ATTACHED_GROUP ? { ...NON_ATTACHED } : { slug: group.toLowerCase(), acronym: group, name: group };

export function mapParliament(parliament: ApiParliament): Parliament {
  return {
    legislature: parliament.legislature,
    updatedAt: parliament.updatedAt,
    seatMap: {
      ...parliament.seatMap,
      seats: parliament.seatMap.seats.map(({ party, deputyId, estimated, ...seat }) => ({
        ...seat,
        partySlug: party ?? groupParty(seat.group).slug,
        deputyId: deputyId ?? null,
        estimated: estimated ?? false,
      })),
    },
    groups: parliament.groups.map((group) => ({ ...group, party: group.party ?? groupParty(group.group) })),
    deputies: parliament.deputies.map(mapDeputySummary),
    initiativeCounts: parliament.initiativeCounts ?? {},
  };
}

type ApiLastVote = NonNullable<ApiInitiative["lastVote"]>;

function mapLastVote(vote: ApiLastVote): NonNullable<Initiative["lastVote"]> {
  const positions = (list: ApiLastVote["favor"]) =>
    list.map(({ party, acronym, count }) => ({ partySlug: party, acronym: acronym ?? null, count: count ?? null }));
  return {
    date: vote.date ?? null,
    phase: vote.phase ?? null,
    result: vote.result,
    unanimous: vote.unanimous,
    favor: positions(vote.favor),
    against: positions(vote.against),
    abstention: positions(vote.abstention),
  };
}

export function mapInitiative(initiative: ApiInitiative): Initiative {
  return {
    id: initiative.id,
    type: initiative.type,
    number: initiative.number ?? null,
    title: plainText(initiative.title),
    status: initiative.status,
    phase: initiative.phase ?? null,
    phaseDate: initiative.phaseDate ?? null,
    submittedAt: initiative.submittedAt ?? null,
    publishedAt: initiative.publishedAt ?? null,
    textUrl: secureUrl(initiative.textUrl),
    // The backend's contract: always this address, from the parliament's id (docs/parliament-api.md). Built here too
    // for an API that doesn't send it yet.
    pageUrl:
      secureUrl(initiative.pageUrl) ??
      `https://www.parlamento.pt/ActividadeParlamentar/Paginas/DetalheIniciativa.aspx?BID=${initiative.id}`,
    authors: {
      parties: initiative.authors.parties,
      deputies: initiative.authors.deputies.map(({ party, ...author }) => ({ ...author, partySlug: party })),
      other: initiative.authors.other ?? null,
    },
    lastVote: initiative.lastVote ? mapLastVote(initiative.lastVote) : null,
    coverage: {
      articles: initiative.coverage?.articles ?? 0,
      sources: initiative.coverage?.sources ?? 0,
      lastAt: initiative.coverage?.lastAt ?? null,
      // As with articles, `source` is the outlet's domain.
      latest: (initiative.coverage?.latest ?? []).map((item) => ({
        id: item.id,
        title: decode(item.title),
        source: sourceName(item.source),
        sourceDomain: item.source,
        publishedAt: item.publishedAt,
      })),
    },
    topics: initiative.topics,
    plain: initiative.plain
      ? {
          // Empty when there is no plain version: headlineOf() then falls back to the official title.
          title: plainText(initiative.plain.title ?? ""),
          type: {
            label: initiative.plain.type.label,
            explainer: initiative.plain.type.explainer ?? "",
            makesLaw: initiative.plain.type.makesLaw ?? true,
          },
          status: { label: initiative.plain.status.label, stage: knownStage(initiative.plain.status.stage) },
        }
      : null,
    presidency:
      initiative.presidency && PRESIDENCY_STATUSES.includes(initiative.presidency.status as PresidencyStatus)
        ? {
            status: initiative.presidency.status as PresidencyStatus,
            sentAt: initiative.presidency.sentAt ?? null,
            promulgatedAt: initiative.presidency.promulgatedAt ?? null,
            promulgationRecorded: initiative.presidency.promulgationRecorded ?? true,
            vetoedAt: initiative.presidency.vetoedAt ?? null,
            vetoKind: initiative.presidency.vetoKind ?? null,
            constitutionalCourt: mapRulings(initiative.presidency.constitutionalCourt),
            vetoes: (initiative.presidency.vetoes ?? []).map((veto) => ({
              date: veto.date ?? null,
              kind: veto.kind ?? null,
              constitutionalCourt: mapRulings(veto.constitutionalCourt),
            })),
            by: initiative.presidency.by ?? null,
          }
        : null,
  };
}

const PRESIDENCY_STATUSES: readonly PresidencyStatus[] = ["pending", "promulgated", "vetoed"];

/** The Constitutional Court's rulings, with a link only when it is a web address. */
const mapRulings = (rulings: { ruling: string; url?: string | null }[] | null | undefined) =>
  (rulings ?? []).map((item) => ({ ruling: item.ruling, url: safeHttpUrl(item.url) }));
const STAGES: readonly PlainStage[] = [
  "submitted",
  "committee",
  "consultation",
  "debate",
  "approved_in_principle",
  "approved",
  "awaiting_president",
  "vetoed",
  "promulgated",
  "published",
  "rejected",
  "not_admitted",
  "withdrawn",
];
const knownStage = (stage: string | null | undefined): PlainStage | null =>
  stage && STAGES.includes(stage as PlainStage) ? (stage as PlainStage) : null;

/** Plain text only; a source that isn't a web link is dropped. Unless the API says otherwise, it was written by AI. */
function mapInitiativeSummary(summary: ApiInitiativeDetail["summary"]): InitiativeDetail["summary"] {
  const text = summary ? plainText(summary.text).trim() : "";
  if (!summary || !text) return null;
  return { text, source: safeHttpUrl(summary.source), generated: summary.generated ?? true };
}

export function mapInitiativeDetail(initiative: ApiInitiativeDetail): InitiativeDetail {
  const positions = (list: { party: string; count: number | null }[]) => list.map(({ party, count }) => ({ partySlug: party, count }));
  return {
    ...mapInitiative(initiative),
    legislature: initiative.legislature ?? null,
    summary: mapInitiativeSummary(initiative.summary),
    votes: initiative.votes.map((vote) => ({
      id: vote.id,
      date: vote.date ?? null,
      phase: vote.phase ?? null,
      result: vote.result,
      unanimous: vote.unanimous,
      favor: positions(vote.favor),
      against: positions(vote.against),
      abstention: positions(vote.abstention),
      absent: positions(vote.absent),
      named: vote.named,
    })),
    articles: initiative.articles.map(mapArticle),
  };
}

export function mapDeputyDetail(deputy: ApiDeputyDetail): DeputyDetail {
  return {
    ...mapDeputySummary(deputy),
    fullName: deputy.fullName,
    party: deputy.partyInfo ?? null,
    situation: deputy.situation ?? null,
    active: deputy.active,
    birthDate: deputy.birthDate ?? null,
    profession: deputy.profession ?? null,
    education: deputy.education,
    roles: deputy.roles,
    committees: deputy.committees.map((committee) => ({
      name: committee.name,
      acronym: committee.acronym ?? null,
      membership: committee.membership ?? null,
      role: committee.role ?? null,
    })),
    pastLegislatures: deputy.pastLegislatures,
    // A date is never shown without its source: one without a web link, or that isn't a day, is dropped.
    positionDates: deputy.positionDates.flatMap((item) => {
      const parsed = positionDateSchema.safeParse(item);
      const source = parsed.success ? safeHttpUrl(parsed.data.source) : null;
      return parsed.success && parsed.data.since && source ? [{ title: parsed.data.title, since: parsed.data.since, source }] : [];
    }),
    links: deputy.links.flatMap((link) => {
      const url = safeHttpUrl(link.url);
      return url ? [{ network: link.network, url }] : [];
    }),
    initiatives: { ...deputy.initiatives, latest: deputy.initiatives.latest.map(mapInitiative) },
    articles: deputy.articles.map(mapArticle),
    asOf: deputy.asOf ?? null,
  };
}

export function mapDeputyVotes(page: ApiDeputyVotesPage): DeputyVotesPage {
  const { votesRecorded, votesInferred, againstCaucus, ...counts } = page.summary;
  return {
    asOf: page.asOf ?? null,
    summary: {
      ...counts,
      caucus:
        votesRecorded != null && votesInferred != null && againstCaucus != null
          ? { recorded: votesRecorded, inferred: votesInferred, against: againstCaucus }
          : null,
    },
    votes: page.items.map((item) => ({
      initiative: { ...item.initiative, number: item.initiative.number ?? null, title: plainText(item.initiative.title) },
      vote: { ...item.vote, date: item.vote.date ?? null, phase: item.vote.phase ?? null },
      position: item.position,
      basis: item.basis,
    })),
    nextCursor: page.nextCursor,
  };
}

export function mapGovernmentMember(member: ApiGovernmentMember): GovernmentMember {
  return {
    id: member.id,
    name: member.name,
    title: member.title,
    kind: member.kind,
    gender: member.gender ?? null,
    photoUrl: secureUrl(member.photoUrl),
    startDate: member.startDate ?? null,
    endDate: member.endDate ?? null,
    deputyId: member.deputyId ?? null,
    partySlug: member.party ?? null,
    partySource: member.party ? (member.partySource ?? null) : null,
    independent: !member.party && member.independent === true,
    areaName: member.areaName ?? null,
    summary: plainText(member.summary ?? "") || null,
  };
}

function mapExplanationSource(source: { label: string; url?: string | null } | null | undefined): ExplanationSource | null {
  return source ? { label: source.label, url: safeHttpUrl(source.url) } : null;
}

export function mapGovernment(data: ApiGovernment): Government {
  return {
    code: data.government.code,
    name: data.government.name,
    startDate: data.government.startDate ?? null,
    updatedAt: data.government.updatedAt ?? null,
    primeMinister: data.primeMinister ? mapGovernmentMember(data.primeMinister) : null,
    ministries: data.ministries.map((ministry) => ({
      area: ministry.area,
      name: ministry.name,
      minister: ministry.minister ? mapGovernmentMember(ministry.minister) : null,
      secretaries: ministry.secretaries.map(mapGovernmentMember),
      summary: plainText(ministry.summary ?? "") || null,
      source: mapExplanationSource(ministry.source),
      aiGenerated: ministry.aiGenerated === true,
    })),
    former: data.former.map(mapGovernmentMember),
  };
}

export function mapGovernmentMemberDetail(member: ApiGovernmentMemberDetail): GovernmentMemberDetail {
  return {
    id: member.id,
    name: member.name,
    gender: member.gender ?? null,
    photoUrl: secureUrl(member.photoUrl),
    bio: member.bio.map(plainText).filter(Boolean),
    links: member.links.flatMap((link) => {
      const url = safeHttpUrl(link.url);
      return url ? [{ network: link.network, url }] : [];
    }),
    inOffice: member.inOffice,
    partySlug: member.party ?? member.deputy?.party ?? null,
    partySource: member.partySource === "deputy" || member.partySource === "curated" ? member.partySource : null,
    independent: member.independent ?? false,
    deputy: member.deputy ? { id: member.deputy.id, name: member.deputy.name, partySlug: member.deputy.party ?? null } : null,
    positions: member.positions.map((position) => ({
      title: position.title,
      kind: position.kind,
      areaName: position.areaName ?? null,
      government: position.government ?? null,
      startDate: position.startDate ?? null,
      endDate: position.endDate ?? null,
      url: safeHttpUrl(position.url),
    })),
    articles: member.articles.map(mapArticle),
    role: member.role
      ? {
          title: member.role.title,
          oneLiner: plainText(member.role.oneLiner ?? "") || null,
          duties: member.role.duties.map((duty) => ({ title: plainText(duty.title), text: plainText(duty.text) })),
          titleNote: plainText(member.role.titleNote ?? "") || null,
          source: mapExplanationSource(member.role.source),
          aiGenerated: member.role.aiGenerated === true,
        }
      : null,
    inPractice: member.inPractice.flatMap((item) => {
      const url = safeHttpUrl(item.url);
      return url
        ? [
            {
              date: item.date,
              text: plainText(item.text),
              url,
              sourceLabel: item.sourceLabel ?? null,
              aiGenerated: item.aiGenerated === true,
            },
          ]
        : [];
    }),
  };
}

type ApiTurnout = NonNullable<ApiElectionResult["turnout"]>;
type ApiElectionList = ApiElectionResult["lists"][number];
type ApiPlace = ApiElectionResult["place"];

const mapTurnout = (turnout: ApiTurnout | null | undefined): ElectionTurnout | null =>
  turnout
    ? {
        registered: turnout.registered ?? null,
        voters: turnout.voters ?? null,
        turnoutPct: turnout.turnoutPct ?? null,
        blank: turnout.blank ?? null,
        null: turnout.null ?? null,
        totalMandates: turnout.totalMandates ?? null,
      }
    : null;

/** A list with more than one of our parties is a coalition, whatever the flag says. */
const mapElectionList = (item: ApiElectionList): ElectionList => ({
  list: item.list,
  name: item.name?.trim() || item.list,
  partySlugs: item.partySlugs,
  coalition: Boolean(item.coalition) || item.partySlugs.length > 1,
  citizens: Boolean(item.citizens),
  votes: item.votes,
  pct: item.pct ?? null,
  validPct: item.validPct ?? null,
  mandates: item.mandates ?? null,
  presidents: item.presidents ?? null,
});

const mapPlace = (place: ApiPlace): Place => ({ key: place.key, name: place.name, level: place.level, dicofre: place.dicofre ?? null });

const mapElectionSummary = (election: ApiElectionResult["election"] & { type: ElectionType }) => ({
  id: election.id,
  type: election.type,
  name: election.name,
  date: election.date,
  organs: election.organs,
  sourceUrl: safeHttpUrl(election.sourceUrl),
  deepestLevel: election.deepestLevel ?? null,
  round: election.round ?? null,
  questions: election.questions ?? null,
});

const knownType = <T extends { type: string }>(item: T): item is T & { type: ElectionType } => isElectionType(item.type);

/** Kinds this site doesn't know yet are left out. */
export function mapElections(api: ApiElections): Election[] {
  return api.items.filter(knownType).map((item) => ({
    ...mapElectionSummary(item),
    turnout: mapTurnout(item.turnout),
    winner: item.winner ? mapElectionList(item.winner) : null,
    podium: (item.podium ?? []).map(mapElectionList),
    imported: item.imported ?? true,
  }));
}

/** Null for a kind this site doesn't know yet. */
export function mapElectionResult(api: ApiElectionResult): ElectionResult | null {
  const { election } = api;
  if (!knownType(election)) return null;
  return {
    election: mapElectionSummary(election),
    organ: api.organ,
    place: mapPlace(api.place),
    breadcrumb: api.breadcrumb.map(mapPlace),
    turnout: mapTurnout(api.turnout),
    lists: api.lists.map(mapElectionList),
    children: api.children.map((child) => ({
      ...mapPlace(child),
      turnoutPct: child.turnoutPct ?? null,
      winner: child.winner ? { ...child.winner, validPct: child.winner.validPct ?? null } : null,
    })),
  };
}

const END_REASONS: readonly GovernmentEndReason[] = [
  "end_of_term",
  "early_election",
  "censure",
  "confidence_rejected",
  "programme_rejected",
  "resignation",
  "dismissed",
  "death",
  "provisional",
  "in_office",
];

export function mapGovernmentHistory(api: ApiGovernmentHistory): GovernmentHistory {
  return {
    governments: api.items.map((item) => ({
      code: item.code,
      kind: item.kind === "provisional" ? "provisional" : "constitutional",
      name: item.name,
      primeMinister: item.primeMinister,
      start: item.start,
      end: item.end,
      days: item.days,
      parties: item.parties,
      support: item.support ?? null,
      endReason: END_REASONS.find((reason) => reason === item.endReason) ?? null,
      endNote: item.endNote ?? null,
      portalUrl: safeHttpUrl(item.portalUrl),
      current: item.current ?? item.end === null,
    })),
    source: safeHttpUrl(api.source),
  };
}

/** Governments come from their own endpoint; editorial kinds planned for later are dropped until the site knows them. */
export function mapTimeline(api: ApiTimeline): TimelineEvent[] {
  return api.items.flatMap((item) =>
    item.kind === "election" || item.kind === "president"
      ? [
          {
            kind: item.kind,
            date: item.date,
            endDate: item.endDate ?? null,
            title: item.title,
            detail: item.detail ?? null,
            electionId: item.ref?.kind === "election" ? item.ref.id : null,
          },
        ]
      : [],
  );
}

const EDITORIAL_KINDS: readonly EditorialKind[] = ["article", "opinion", "podcast", "interview", "video"];

/** Players we allow in an iframe, matching the API's list; anything else is dropped. */
const EMBED_HOSTS = ["www.youtube-nocookie.com", "player.vimeo.com", "open.spotify.com", "w.soundcloud.com", "embed.podcasts.apple.com"];

export function safeEmbedUrl(value: string | null | undefined): string | null {
  const url = safeHttpUrl(value);
  if (!url) return null;
  const parsed = new URL(url);
  return parsed.protocol === "https:" && EMBED_HOSTS.includes(parsed.hostname) ? url : null;
}

export function mapEditorialPost(api: ApiEditorialPost): EditorialPost {
  const embedUrl = safeEmbedUrl(api.media?.embedUrl);
  return {
    id: api.id,
    slug: api.slug,
    kind: EDITORIAL_KINDS.find((kind) => kind === api.kind) ?? "article",
    title: decode(api.title),
    subtitle: api.subtitle ? decode(api.subtitle) : null,
    authorName: api.authorName?.trim() || null,
    coverImageUrl: safeHttpUrl(api.coverImageUrl),
    media: api.media && embedUrl ? { provider: api.media.provider, url: safeHttpUrl(api.media.url) ?? embedUrl, embedUrl } : null,
    tags: api.tags ?? [],
    featured: api.featured ?? false,
    publishedAt: api.publishedAt,
    readingMinutes: api.readingMinutes ?? null,
    ...(typeof api.views === "number" ? { views: api.views } : {}),
    ...(typeof api.recentViews === "number" ? { recentViews: api.recentViews } : {}),
    commentCount: typeof api.commentCount === "number" ? api.commentCount : null,
    importa: typeof api.importa === "number" ? api.importa : typeof api.upvotes === "number" ? api.upvotes : null,
  };
}

export function mapEditorialDetail(api: ApiEditorialDetail): EditorialDetail {
  const links: Record<string, LinkArchive> = {};
  for (const [link, archive] of Object.entries(api.links ?? {})) {
    const mapped = mapLinkArchive(archive);
    if (mapped) links[link] = mapped;
  }
  return { ...mapEditorialPost(api), body: api.body, links };
}
