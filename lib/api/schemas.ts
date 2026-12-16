import { z } from "zod";

/** A party's leader (see the backend's docs/parties-api.md). */
export const leaderSchema = z.object({
  name: z.string(),
  title: z.string().nullish(),
  deputyId: z.number().nullish().catch(null),
  governmentMemberId: z.string().nullish().catch(null),
  /** When they were elected to the post, "YYYY-MM-DD"; null when no source gives the day. */
  since: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .catch(null),
  /** The news report that gives `since`. */
  sinceSource: z.string().nullish().catch(null),
  /** When the leadership was last confirmed, and how: our check of the list, the party's own page, or a news report. */
  verifiedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .catch(null),
  verifiedHow: z.enum(["list", "site", "news"]).nullish().catch(null),
  verifiedSource: z.string().nullish().catch(null),
  /** Who leads is in question (today only the PAN): a sentence in Portuguese and its source. */
  disputed: z.object({ note: z.string(), source: z.string().nullish() }).nullish().catch(null),
});

/** When the data was last synced from Parliament (ISO time); null before the first sync or from an older API. */
export const asOfSchema = z.string().nullish().catch(null);

/** One list a party ran in at the latest legislativas, and who ran in it (`lastElection.byList`). */
export const partyElectionListSchema = z.object({
  list: z.string(),
  votes: z.number(),
  validPct: z.number().nullish().catch(null),
  mandates: z.number().nullish().catch(null),
  parties: z.array(z.string()).catch([]),
});

export const partySchema = z.object({
  slug: z.string(),
  acronym: z.string(),
  name: z.string(),
  website: z.string().nullish(),
  /** Seats now and the latest legislativas; only in the list of parties. */
  assemblySeats: z.number().nullish(),
  lastElection: z
    .object({
      id: z.string(),
      votes: z.number(),
      validPct: z.number().nullish().catch(null),
      mandates: z.number().nullish().catch(null),
      coalition: z.boolean().catch(false),
      /** Each list's own result; read one by one in the mapper; [] from an older API. */
      byList: z.array(z.unknown()).nullish().catch(null),
    })
    .nullish(),
  /** Seats and votes as of the last parliament sync. */
  asOf: asOfSchema,
  /** People in office whose deputy record belongs to the party: a lower bound. */
  governmentMembers: z.number().nullish(),
  /** Curated by hand, for the parties with seats. */
  leader: leaderSchema
    .extend({
      /** Who shares the post (Livre's two spokespeople); [] for every other party. */
      coLeaders: z.array(z.unknown()).nullish().catch(null),
    })
    .nullish(),
});

const articlePartySchema = partySchema.pick({ slug: true, acronym: true, name: true });

/** Someone named in a news item who has a page here (see the backend's docs/articles-api.md). */
const personMentionSchema = z.object({
  kind: z.enum(["deputy", "government", "president", "local"]),
  id: z.union([z.string(), z.number()]).transform(String),
  name: z.string(),
  /** Where the name was found; null for links made by hand or before the API said. */
  matchedOn: z.enum(["title", "excerpt"]).nullish().catch(null),
});
/** Each mention on its own: one we can't read is dropped, the rest still link. */
export const peopleSchema = z
  .array(z.unknown())
  .nullish()
  .transform((items) =>
    (items ?? []).flatMap((item) => {
      const parsed = personMentionSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  );

/** A link's web archive copies and check (backend docs/archive.md); null until there's either. Anything malformed: none. */
export const linkArchiveSchema = z
  .object({
    status: z.enum(["ok", "broken", "redirected", "unknown"]).catch("unknown"),
    arquivoPt: z.string().nullish(),
    wayback: z.string().nullish(),
    archivedAt: z.string().nullish(),
    checkedAt: z.string().nullish(),
  })
  .nullish()
  .catch(null);

export const articleSchema = z.object({
  id: z.number(),
  title: z.string(),
  excerpt: z.string(),
  url: z.string(),
  source: z.string(),
  imageUrl: z.string().nullable(),
  publishedAt: z.string(),
  commentCount: z.number(),
  /** Reads on our article page, one per reader per article per day; while the API doesn't send it, none is shown. */
  views: z.number().nullish(),
  /** Readers' votes; while the API doesn't send them, no voting is shown. */
  upvotes: z.number().nullish(),
  downvotes: z.number().nullish(),
  parties: z.array(articlePartySchema),
  /** The story it belongs to, with the other outlets' versions; null for a few minutes after it is found. */
  storyId: z.number().nullish(),
  /** What the outlet marks it as; only news makes stories. Unknown or missing (an older API): none. */
  kind: z.enum(["news", "opinion", "podcast", "newsletter"]).nullish().catch(null),
  /** Initiatives the article mentions; only on the detail. */
  initiatives: z.array(z.object({ id: z.number(), title: z.string() })).nullish(),
  /** Everyone named in it who has a page here, most mentioned first. */
  people: peopleSchema.optional(),
  archive: linkArchiveSchema,
});

export const articlePageSchema = z.object({
  items: z.array(articleSchema),
  nextCursor: z.string().nullable(),
  /** How many articles match the filters, the same on every page. */
  total: z.number().nullish(),
});

export const commentSchema = z.object({
  id: z.number(),
  parentId: z.number().nullable(),
  username: z.string().nullable(),
  body: z.string(),
  createdAt: z.string(),
  /** The commenter's own side on a story ("Concordo"/"Discordo"), and readers' likes. Absent on older APIs. */
  stance: z.enum(["agree", "disagree"]).nullish(),
  likes: z.number().nullish(),
});

const statusSchema = z.enum(["approved", "in_progress", "rejected", "withdrawn"]);
/** A list whose items are read one by one: one the site can't read (a new status, say) is left out, not the whole page. */
export const readable = <T extends z.ZodType>(item: T) =>
  // Typed as the item's input for whoever builds one (the mocks); any array is read.
  z
    .custom<z.input<T>[]>((value) => Array.isArray(value))
    .transform((items): z.output<T>[] =>
      items.flatMap((entry) => {
        const parsed = item.safeParse(entry);
        return parsed.success ? [parsed.data] : [];
      }),
    );

// Optional extras default to empty, so a missing detail never takes the whole page down.
export const list = <T extends z.ZodType>(item: T) =>
  readable(item)
    .nullish()
    .transform((value) => value ?? []);

export const deputySummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  group: z.string(),
  party: z.string().nullable(),
  constituency: z.string(),
  seat: z.number().nullish(),
  seatEstimated: z.boolean().nullish(),
  positions: list(z.string()),
  parliamentRole: z.string().nullish(),
  photoUrl: z.string().nullish(),
  gender: z.enum(["M", "F"]).nullish(),
});

export const parliamentSchema = z.object({
  legislature: z.string(),
  updatedAt: z.string().nullable(),
  seatMap: z.object({
    source: z.string(),
    width: z.number().positive(),
    height: z.number().positive(),
    seats: z.array(
      z.object({
        number: z.number(),
        group: z.string(),
        /** Null for a deputy outside any group (`group: "Ninsc"`). */
        party: z.string().nullish(),
        x: z.number(),
        y: z.number(),
        deputyId: z.number().nullish(),
        estimated: z.boolean().nullish(),
      }),
    ),
  }),
  /** Ninsc (não inscritos, `party: null`) last, when there are any. */
  groups: z.array(z.object({ group: z.string(), party: articlePartySchema.nullish(), seats: z.number() })),
  deputies: z.array(deputySummarySchema),
  initiativeCounts: z.record(z.string(), z.number()).nullish(),
});

const lastVotePositionSchema = z.object({ party: z.string(), acronym: z.string().nullish().catch(null), count: z.number().nullish() });

export const initiativeSchema = z.object({
  id: z.number(),
  type: z.string(),
  number: z.string().nullish(),
  title: z.string(),
  status: statusSchema,
  phase: z.string().nullish(),
  phaseDate: z.string().nullish(),
  submittedAt: z.string().nullish(),
  publishedAt: z.string().nullish(),
  textUrl: z.string().nullish(),
  /** The initiative's page on parlamento.pt, always set by the backend since its initiative-links change; absent before. */
  pageUrl: z.string().nullish().catch(null),
  authors: z.object({
    parties: list(articlePartySchema),
    deputies: list(z.object({ id: z.number(), name: z.string(), party: z.string().nullable() })),
    other: z.string().nullish(),
  }),
  lastVote: z
    .object({
      date: z.string().nullish(),
      phase: z.string().nullish(),
      result: z.string(),
      unanimous: z.boolean(),
      /** How each party voted, as on GET /initiatives/:id (backend PR #86). Empty from an older API. `deputies` isn't read. */
      favor: list(lastVotePositionSchema),
      against: list(lastVotePositionSchema),
      abstention: list(lastVotePositionSchema),
    })
    .nullish(),
  /** How much news we found about it. Approximate: matched by keywords from the title. */
  coverage: z
    .object({
      articles: z.number(),
      sources: z.number(),
      lastAt: z.string().nullish(),
      /** Proposed: the latest few (up to 3), so the list shows headlines without opening each initiative. */
      latest: z
        .array(z.object({ id: z.number(), title: z.string(), source: z.string(), publishedAt: z.string() }))
        .nullish()
        .catch(null),
    })
    .nullish(),
  topics: list(z.object({ slug: z.string(), label: z.string() })),
  plain: z
    .object({
      /** Null when no plain version could be made: the official title is used. */
      title: z.string().nullish(),
      type: z.object({ label: z.string(), explainer: z.string().nullish(), makesLaw: z.boolean().nullish() }),
      status: z.object({ label: z.string(), stage: z.string().nullish() }),
    })
    .nullish(),
  presidency: z
    .object({
      status: z.string(),
      sentAt: z.string().nullish(),
      promulgatedAt: z.string().nullish(),
      /** False when the Parliament's record skips the promulgation, which is then deduced from publication. */
      promulgationRecorded: z.boolean().nullish(),
      vetoedAt: z.string().nullish(),
      vetoKind: z.enum(["political", "unconstitutionality"]).nullish().catch(null),
      constitutionalCourt: z.array(z.object({ ruling: z.string(), url: z.string().nullish() })).nullish(),
      vetoes: z
        .array(
          z.object({
            date: z.string().nullish(),
            kind: z.enum(["political", "unconstitutionality"]).nullish().catch(null),
            constitutionalCourt: z.array(z.object({ ruling: z.string(), url: z.string().nullish() })).nullish(),
          }),
        )
        .nullish(),
      by: z.string().nullish(),
    })
    .nullish(),
});

const positionSchema = z.object({ party: z.string(), count: z.number().nullable() });
// Absences come as bare party slugs (["be"]): nobody counts an absent group's votes. Both shapes are accepted.
const absentSchema = z.union([positionSchema, z.string().transform((party) => ({ party, count: null }))]);

export const initiativeDetailSchema = initiativeSchema.extend({
  legislature: z.string().nullish(),
  /** «O que propõe»: a few plain sentences on what it proposes, from its official text. Null until written; absent before. */
  summary: z
    .object({ text: z.string(), source: z.string().nullish().catch(null), generated: z.boolean().nullish().catch(null) })
    .nullish()
    .catch(null),
  articles: list(articleSchema),
  votes: list(
    z.object({
      id: z.string(),
      date: z.string().nullish(),
      phase: z.string().nullish(),
      result: z.string(),
      unanimous: z.boolean(),
      favor: list(positionSchema),
      against: list(positionSchema),
      abstention: list(positionSchema),
      absent: list(absentSchema),
      named: list(z.object({ name: z.string(), group: z.string(), position: z.string() })),
    }),
  ),
});

export const initiativePageSchema = z.object({
  items: readable(initiativeSchema),
  nextCursor: z.string().nullable(),
  /** How many match the filters, when the API counts them. */
  total: z.number().nullish(),
  stages: z.array(z.object({ key: z.string(), label: z.string(), plain: z.string().nullish(), count: z.number() })).nullish(),
});

/** One entry of a deputy's `positionDates`. */
export const positionDateSchema = z.object({
  title: z.string(),
  since: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .catch(null),
  source: z.string().nullish().catch(null),
});

export const deputyDetailSchema = deputySummarySchema.extend({
  fullName: z.string(),
  partyInfo: articlePartySchema.nullish(),
  situation: z.string().nullish(),
  active: z.boolean(),
  birthDate: z.string().nullish(),
  profession: z.string().nullish(),
  education: list(z.object({ course: z.string(), completed: z.boolean() })),
  roles: list(z.object({ title: z.string(), current: z.boolean() })),
  committees: list(
    z.object({ name: z.string(), acronym: z.string().nullish(), membership: z.string().nullish(), role: z.string().nullish() }),
  ),
  pastLegislatures: list(z.string()),
  /**
   * When each current post began, with the source that gives the day: the party post from the curated leaders list,
   * group and committee roles from Parliament's own data. Read one by one in the mapper; [] from an older API.
   */
  positionDates: z
    .array(z.unknown())
    .nullish()
    .catch([])
    .transform((value) => value ?? []),
  /** Official site, Wikipedia, social accounts and Wikidata: for the page and the structured data's sameAs. */
  links: list(z.object({ network: z.string(), url: z.string() })),
  initiatives: z.object({ total: z.number(), approved: z.number(), latest: list(initiativeSchema) }),
  articles: list(articleSchema),
  asOf: asOfSchema,
});

const voteBasisSchema = z.enum(["named", "group", "unanimous", "absent", "unknown"]);

export const deputyVotesPageSchema = z.object({
  summary: z.object({
    favor: z.number(),
    against: z.number(),
    abstention: z.number(),
    absent: z.number(),
    unknown: z.number(),
    brokeRanks: z.number(),
    // Votes with an individual record, positions taken from the group, and the recorded ones that differ from the group.
    votesRecorded: z.number().nullish().catch(null),
    votesInferred: z.number().nullish().catch(null),
    againstCaucus: z.number().nullish().catch(null),
  }),
  asOf: asOfSchema,
  items: readable(
    z.object({
      initiative: z.object({ id: z.number(), type: z.string(), number: z.string().nullish(), title: z.string(), status: statusSchema }),
      vote: z.object({ id: z.string(), date: z.string().nullish(), phase: z.string().nullish(), result: z.string() }),
      position: z.enum(["favor", "against", "abstention"]).nullable(),
      basis: voteBasisSchema,
    }),
  ),
  nextCursor: z.string().nullable(),
});

const memberKindSchema = z.enum(["prime_minister", "minister", "secretary_of_state"]);

export const governmentMemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  kind: memberKindSchema,
  gender: z.enum(["M", "F"]).nullish(),
  photoUrl: z.string().nullish(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  deputyId: z.number().nullish(),
  party: z.string().nullish(),
  /** Where the party comes from: their deputy record, or a short list of public party membership. */
  partySource: z.enum(["deputy", "curated"]).nullish().catch(null),
  /** True when public record says they belong to no party; false with no party means unknown. */
  independent: z.boolean().nullish(),
  areaName: z.string().nullish(),
  /** «O que faz», one line; null when not written yet (secretaries of state, for now). */
  summary: z.string().nullish().catch(null),
});

/** Where an explanation comes from: the article of the Government's organic law. */
const explanationSourceSchema = z.object({ label: z.string(), url: z.string().nullish() }).nullish().catch(null);

export const governmentSchema = z.object({
  government: z.object({ code: z.string(), name: z.string(), startDate: z.string().nullish(), updatedAt: z.string().nullish() }),
  primeMinister: governmentMemberSchema.nullable(),
  ministries: list(
    z.object({
      area: z.string(),
      name: z.string(),
      minister: governmentMemberSchema.nullable(),
      secretaries: list(governmentMemberSchema),
      /** «Trata de …», from the organic law; null when not written yet. */
      summary: z.string().nullish().catch(null),
      source: explanationSourceSchema,
      /** The summaries (the ministry's and its members') were written by AI from the source. */
      aiGenerated: z.boolean().nullish().catch(null),
    }),
  ),
  former: list(governmentMemberSchema),
});

export const governmentMemberDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  gender: z.enum(["M", "F"]).nullish(),
  photoUrl: z.string().nullish(),
  bio: list(z.string()),
  links: list(z.object({ network: z.string(), url: z.string() })),
  inOffice: z.boolean(),
  party: z.string().nullish(),
  partySource: z.string().nullish(),
  independent: z.boolean().nullish(),
  deputy: z.object({ id: z.number(), name: z.string(), party: z.string().nullish() }).nullish(),
  positions: list(
    z.object({
      title: z.string(),
      kind: memberKindSchema,
      area: z.string().nullish(),
      areaName: z.string().nullish(),
      government: z.string().nullish(),
      startDate: z.string().nullish(),
      endDate: z.string().nullish(),
      url: z.string().nullish(),
    }),
  ),
  articles: list(articleSchema),
  /** What their post does (the current one, else the last); null for secretaries of state for now. */
  role: z
    .object({
      title: z.string(),
      oneLiner: z.string().nullish(),
      duties: list(z.object({ title: z.string(), text: z.string() })),
      titleNote: z.string().nullish(),
      source: explanationSourceSchema,
      aiGenerated: z.boolean().nullish(),
    })
    .nullish()
    .catch(null),
  /** «Na prática»: what they did, from the Government's own news; latest first. */
  inPractice: list(
    z.object({
      date: z.string(),
      text: z.string(),
      url: z.string(),
      sourceLabel: z.string().nullish(),
      aiGenerated: z.boolean().nullish(),
    }),
  ),
});

/** Any string: a kind this site doesn't know yet is left out by the mapper, never failing the whole list. */
const electionTypeSchema = z.string();
const placeLevelSchema = z.enum(["global", "national", "foreign", "district", "municipality", "parish"]);

const turnoutSchema = z.object({
  registered: z.number().nullish(),
  voters: z.number().nullish(),
  turnoutPct: z.number().nullish(),
  blank: z.number().nullish(),
  null: z.number().nullish(),
  totalMandates: z.number().nullish(),
});

const electionListSchema = z.object({
  list: z.string(),
  name: z.string().nullish(),
  partySlugs: list(z.string()),
  coalition: z.boolean().nullish(),
  citizens: z.boolean().nullish(),
  votes: z.number(),
  pct: z.number().nullish(),
  validPct: z.number().nullish(),
  mandates: z.number().nullish(),
  presidents: z.number().nullish(),
});

const placeSchema = z.object({ key: z.string(), name: z.string(), level: placeLevelSchema, dicofre: z.string().nullish() });

const electionSummarySchema = z.object({
  id: z.string(),
  type: electionTypeSchema,
  name: z.string(),
  date: z.string(),
  organs: list(z.string()),
  sourceUrl: z.string().nullish(),
  /** How far down the results go: older elections often have them only for the country or by district. */
  deepestLevel: z.enum(["country", "district", "municipality", "parish"]).nullish().catch(null),
  /** Presidenciais: 1 or 2. */
  round: z.number().int().nullish().catch(null),
  /** Referendums: the question asked, by organ (`{ "RN": "Concorda com…?" }`). */
  questions: z.record(z.string(), z.string()).nullish().catch(null),
});

export const electionsSchema = z.object({
  items: z.array(
    electionSummarySchema.extend({
      turnout: turnoutSchema.nullish(),
      winner: electionListSchema.nullish(),
      /** The top three, winner first. */
      podium: z.array(electionListSchema).nullish().catch(null),
      imported: z.boolean().nullish(),
    }),
  ),
  /** The next election of each kind, regionais included; `date` null until the decree sets it. */
  upcoming: list(
    z.object({
      type: z.string(),
      name: z.string(),
      year: z.number().nullish(),
      date: z.string().nullish(),
      confirmed: z.boolean().nullish(),
      window: z.string().nullish(),
      basis: z.string().nullish(),
    }),
  ),
});

export const electionResultSchema = z.object({
  election: electionSummarySchema,
  organ: z.string(),
  place: placeSchema,
  breadcrumb: list(placeSchema),
  turnout: turnoutSchema.nullish(),
  lists: list(electionListSchema),
  children: list(
    placeSchema.extend({
      turnoutPct: z.number().nullish(),
      winner: z.object({ list: z.string(), partySlugs: list(z.string()), votes: z.number(), validPct: z.number().nullish() }).nullish(),
    }),
  ),
});

export const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export type ApiParty = z.infer<typeof partySchema>;
export type ApiLeader = z.infer<typeof leaderSchema>;
export type ApiArticle = z.infer<typeof articleSchema>;
export type ApiLinkArchive = z.infer<typeof linkArchiveSchema>;
export type ApiComment = z.infer<typeof commentSchema>;
export type ApiDeputySummary = z.infer<typeof deputySummarySchema>;
export type ApiDeputyDetail = z.infer<typeof deputyDetailSchema>;
export type ApiParliament = z.infer<typeof parliamentSchema>;
export type ApiInitiative = z.infer<typeof initiativeSchema>;
export type ApiInitiativeDetail = z.infer<typeof initiativeDetailSchema>;
/** What the API sends, before defaults are applied. Used by the mock API. */
export type ApiParliamentInput = z.input<typeof parliamentSchema>;
export type ApiInitiativeInput = z.input<typeof initiativeSchema>;
export type ApiInitiativeDetailInput = z.input<typeof initiativeDetailSchema>;
export type ApiDeputyDetailInput = z.input<typeof deputyDetailSchema>;
export type ApiDeputyVotesPage = z.infer<typeof deputyVotesPageSchema>;
export type ApiGovernment = z.infer<typeof governmentSchema>;
export type ApiGovernmentInput = z.input<typeof governmentSchema>;
export type ApiGovernmentMember = z.infer<typeof governmentMemberSchema>;
export type ApiGovernmentMemberDetail = z.infer<typeof governmentMemberDetailSchema>;
export type ApiGovernmentMemberDetailInput = z.input<typeof governmentMemberDetailSchema>;
export type ApiElections = z.infer<typeof electionsSchema>;
export type ApiElectionsInput = z.input<typeof electionsSchema>;
export type ApiElectionResult = z.infer<typeof electionResultSchema>;
export type ApiElectionResultInput = z.input<typeof electionResultSchema>;

export const governmentHistorySchema = z.object({
  items: z.array(
    z.object({
      code: z.string(),
      kind: z.string(),
      name: z.string(),
      primeMinister: z.string(),
      start: z.string(),
      end: z.string().nullable(),
      days: z.number(),
      parties: z.array(articlePartySchema),
      support: z.string().nullish(),
      endReason: z.string().nullish(),
      endNote: z.string().nullish(),
      portalUrl: z.string().nullish(),
      current: z.boolean().nullish(),
    }),
  ),
  source: z.string().nullish(),
});

export const timelineSchema = z.object({
  items: z.array(
    z.object({
      kind: z.string(),
      date: z.string(),
      endDate: z.string().nullish(),
      title: z.string(),
      detail: z.string().nullish(),
      ref: z.object({ kind: z.string(), id: z.string() }).nullish(),
    }),
  ),
});

export type ApiGovernmentHistory = z.infer<typeof governmentHistorySchema>;
export type ApiGovernmentHistoryInput = z.input<typeof governmentHistorySchema>;
export type ApiTimeline = z.infer<typeof timelineSchema>;
export type ApiTimelineInput = z.input<typeof timelineSchema>;

export const editorialPostSchema = z.object({
  id: z.number(),
  slug: z.string(),
  kind: z.string(),
  title: z.string(),
  subtitle: z.string().nullish(),
  authorName: z.string().nullish(),
  coverImageUrl: z.string().nullish(),
  media: z.object({ provider: z.string(), url: z.string(), embedUrl: z.string() }).nullish(),
  tags: z.array(z.string()).nullish(),
  featured: z.boolean().nullish(),
  publishedAt: z.string(),
  readingMinutes: z.number().int().positive().nullish().catch(null),
  /** Reads since publication. */
  views: z.number().nullish(),
  /** Reads over the asked period, only with `sort=popular` (which is ordered by it). */
  recentViews: z.number().nullish(),
  /** Visible comments and readers' votes, once the API sends them on posts (asked of the backend). */
  commentCount: z.number().nullish(),
  /** Readers who marked the post "Importa"; `upvotes` carries the same number while the API sends both. */
  importa: z.number().nullish(),
  upvotes: z.number().nullish(),
});

export const editorialPageSchema = z.object({ items: z.array(editorialPostSchema), total: z.number() });
export const editorialDetailSchema = editorialPostSchema.extend({
  body: z.string(),
  /** The archive of each outside link in it, keyed by the link exactly as written; links with nothing yet are left out. */
  links: z.record(z.string(), linkArchiveSchema).nullish().catch(null),
});

export type ApiEditorialPost = z.infer<typeof editorialPostSchema>;
export type ApiEditorialDetail = z.infer<typeof editorialDetailSchema>;
export type ApiEditorialDetailInput = z.input<typeof editorialDetailSchema>;
