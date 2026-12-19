import type { Metadata } from "next";
import Link from "next/link";
import { ScrollToTop } from "@/components/ScrollToTop";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { CareerPath } from "@/components/CareerPath";
import { GovernmentPortrait } from "@/components/GovernmentPortrait";
import { RecordsBox } from "@/components/Records";
import { ArticleActions } from "@/components/ArticleActions";
import { PartyLogo } from "@/components/PartyLogo";
import { ApiError, calmly, getGovernment, getGovernmentMember, getParties } from "@/lib/api/client";
import { tryPersonPath } from "@/lib/api/people";
import { formatDate, formatLongDate } from "@/lib/format";
import { tidyName } from "@/lib/elections";
import { partyColor } from "@/lib/parliament";
import { FEATURES } from "@/lib/features";
import type { Government, GovernmentMember, GovernmentMemberKind } from "@/lib/types";
import { governmentMemberSummary } from "@/lib/personSummary";
import { breadcrumbs, jsonLd, personLd, pageTitle } from "@/lib/seo";
import { WhoIs } from "@/components/WhoIs";
import { Duties, ExplanationNote, OneLiner, TitleNote } from "@/components/GovernmentRole";
import { AI_FROM_NEWS, aiSummariesNote, quickQuestions, ROLE_PATHS } from "@/lib/governmentExplained";

type Props = { params: Promise<{ id: string }> };

/** One request per page, shared by the metadata and the page. Null when there is no such member. */
const loadMember = cache(async (id: string) => {
  if (!/^[0-9a-f]{32}$/.test(id)) return null;
  try {
    return await getGovernmentMember(id);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

/** Everything the page and its metadata share: the member, their path, the Government in office and the parties. */
const loadAll = cache(async (id: string) => {
  const [member, path, government, parties] = await Promise.all([
    loadMember(id),
    /^[0-9a-f]{32}$/.test(id) ? tryPersonPath("government", id) : null,
    getGovernment().catch(calmly(null)),
    getParties().catch(calmly([])),
  ]);
  if (!member) return null;
  const current = member.positions.find((position) => !position.endDate) ?? member.positions[0];
  const party = parties.find((item) => item.slug === member.partySlug) ?? null;
  const governmentName =
    current?.government && government?.code === current.government ? government.name : (current?.government?.toUpperCase() ?? null);
  const summary = governmentMemberSummary(member, path, { partyAcronym: party?.acronym ?? null, governmentName });
  return { member, path, government, parties, current, party, governmentName, summary };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await loadAll((await params).id);
  if (!loaded) return { title: "Membro do Governo não encontrado" };
  return {
    title: pageTitle(loaded.summary.title),
    description: loaded.summary.description,
    alternates: { canonical: `/governo/${loaded.member.id}` },
  };
}

/** "Chefe do Governo", "Ministra", "Secretário de Estado": what the role is, in a word or two. */
function roleOf(kind: GovernmentMemberKind, female: boolean) {
  if (kind === "prime_minister") return "Chefe do Governo";
  if (kind === "minister") return female ? "Ministra" : "Ministro";
  return female ? "Secretária de Estado" : "Secretário de Estado";
}

type TeamGroup = { label: string; people: GovernmentMember[] };

/** «Onde encaixa»: whom they answer to, and who works under them (or beside them, for a secretary of state). */
type Fit = { above: GovernmentMember | null; below: TeamGroup | null; note: string | null };

function fitOf(id: string, government: Government | null): Fit | null {
  if (!government) return null;
  const pm = government.primeMinister;
  if (pm?.id === id) {
    const ministers = government.ministries.flatMap((ministry) =>
      ministry.minister && ministry.minister.id !== id ? [ministry.minister] : [],
    );
    return { above: null, below: ministers.length ? { label: "Os ministros", people: ministers } : null, note: "Chefia o Governo." };
  }
  const own = government.ministries.find((ministry) => ministry.minister?.id === id);
  if (own)
    return {
      above: pm,
      below: own.secretaries.length ? { label: "Secretários de Estado", people: own.secretaries } : null,
      note: own.name,
    };
  const under = government.ministries.find((ministry) => ministry.secretaries.some((person) => person.id === id));
  if (under) {
    const others = under.secretaries.filter((person) => person.id !== id);
    return { above: under.minister, below: others.length ? { label: "Na mesma equipa", people: others } : null, note: under.name };
  }
  return null;
}

/** "fev. 2026" for «Na prática». */
const monthOf = (date: string) => {
  const parsed = new Date(`${date.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? date
    : new Intl.DateTimeFormat("pt-PT", { month: "short", year: "numeric", timeZone: "Europe/Lisbon" }).format(parsed);
};

/** "XXV" from "XXV Governo Constitucional". */
const romanOf = (name: string) => name.split(" ")[0] ?? name;

export default async function GovernmentMemberPage({ params }: Props) {
  await connection();
  const { id } = await params;
  const loaded = await loadAll(id);
  if (!loaded) notFound();
  const { member, path, government, parties, current, party, governmentName, summary } = loaded;
  const female = member.gender === "F";
  const color = member.partySlug ? partyColor(member.partySlug) : "var(--ink)";
  const fit = member.inOffice ? fitOf(member.id, government) : null;
  const role = member.role;
  const kind = current?.kind ?? "minister";
  const since =
    member.positions
      .map((position) => position.startDate)
      .filter((day): day is string => Boolean(day))
      .sort()[0] ?? null;

  return (
    <article data-wide className="pb-4">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd([
            personLd({
              path: `/governo/${member.id}`,
              name: member.name,
              jobTitle: member.positions[0]?.title,
              photoUrl: member.photoUrl,
              party: parties.find((party) => party.slug === member.partySlug) ?? null,
              worksFor: member.inOffice ? "government" : undefined,
              sameAs: member.links.map((link) => link.url),
              description: summary.sentences.join(" "),
            }),
            breadcrumbs([
              { name: "Governo", path: "/governo" },
              { name: member.name, path: `/governo/${member.id}` },
            ]),
          ]),
        }}
      />
      <ScrollToTop id={String(id)} />
      <nav aria-label="Caminho" className="mb-4 flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
        <Link href="/governo" className="hover:text-ink hover:underline">
          ← Governo
        </Link>
        {governmentName && (
          <>
            <span aria-hidden="true">/</span>
            <span className="text-ink">{governmentName}</span>
          </>
        )}
      </nav>

      <header
        className="relative overflow-hidden rounded-2xl border border-t-4 border-line p-5 sm:p-6"
        style={{
          borderTopColor: color,
          backgroundImage: `linear-gradient(135deg, color-mix(in srgb, ${color} 16%, transparent), transparent 45%)`,
        }}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="relative shrink-0 self-start rounded-full p-1" style={{ boxShadow: `0 0 0 3px ${color}` }}>
            <GovernmentPortrait name={member.name} photoUrl={member.photoUrl} size="lg" />
            {party && (
              <span
                className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 bg-paper px-2 py-0.5 font-mono text-[10px] font-bold text-ink"
                style={{ borderColor: color }}
              >
                {party.acronym}
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold">
              {member.inOffice ? (
                <Chip color="var(--stage-law)">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                  Em funções
                </Chip>
              ) : (
                <Chip color="var(--muted)">Já não está no Governo{current?.endDate ? ` · saiu a ${formatDate(current.endDate)}` : ""}</Chip>
              )}
              {governmentName && <Chip color="var(--stage-submitted)">Governo · {romanOf(governmentName)}</Chip>}
              {current && <Chip color="var(--muted)">{roleOf(current.kind, female)}</Chip>}
            </p>
            <h1 className="mt-2 text-4xl font-bold leading-tight sm:text-5xl">{member.name}</h1>
            {current && <p className="mt-1 text-lg text-muted">{current.title}</p>}
          </div>
          <div className="sm:self-start">
            <ArticleActions title={member.name} />
          </div>
        </div>
        {role?.oneLiner && (
          <div className="mt-5">
            <OneLiner text={role.oneLiner} />
          </div>
        )}
        {member.deputy && (
          <p className="mt-5 flex flex-wrap items-center gap-2 rounded-xl bg-surface p-3 text-sm">
            <span>
              {female ? "Foi eleita deputada" : "Foi eleito deputado"} nesta legislatura e suspendeu o mandato para entrar no Governo.
            </span>
            <Link href={`/deputados/${member.deputy.id}`} className="font-mono text-link underline">
              Ver ficha de deputado
            </Link>
          </p>
        )}
      </header>

      <div className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {role && (role.duties.length > 0 || role.titleNote) && (
            <Section title="O que faz este cargo" id="o-cargo">
              <Duties duties={role.duties} layout="cards" />
              {role.titleNote && (
                <div className="mt-4">
                  <TitleNote title={role.title} note={role.titleNote} />
                </div>
              )}
              <div className="mt-3">
                <ExplanationNote source={role.source} aiGenerated={role.aiGenerated} />
              </div>
            </Section>
          )}

          {fit && (fit.above || fit.below) && (
            <Section title="Onde encaixa" id="onde-encaixa">
              <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-4 sm:p-6">
                {fit.above && (
                  <>
                    <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-muted">Responde a</p>
                    <PersonChip person={fit.above} />
                    <span aria-hidden="true" className="h-6 w-0.5 bg-line" />
                  </>
                )}
                <div className="flex items-center gap-3 rounded-xl border-2 bg-paper px-4 py-2.5" style={{ borderColor: color }}>
                  <GovernmentPortrait name={member.name} photoUrl={member.photoUrl} size="xs" />
                  <span>
                    <span className="block font-bold leading-snug">{member.name}</span>
                    <span className="block text-xs text-muted">{fit.note ? `${fit.note} · está aqui` : "Está aqui"}</span>
                  </span>
                </div>
                {fit.below && (
                  <>
                    <span aria-hidden="true" className="h-6 w-0.5 bg-line" />
                    <p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted">{fit.below.label}</p>
                    <ul className="grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                      {fit.below.people.map((person) => (
                        <li key={person.id}>
                          <PersonChip person={person} wide />
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              {[fit.above, ...(fit.below?.people ?? [])].some((person) => person?.summary) && (
                <p className="mt-2 font-mono text-[11px] text-muted">
                  O que cada um faz:{" "}
                  {aiSummariesNote(
                    [fit.above, ...(fit.below?.people ?? [])].some((person) => person?.summary && person.kind === "secretary_of_state"),
                  )}
                </p>
              )}
            </Section>
          )}

          {member.inPractice.length > 0 && (
            <Section title="Na prática" id="na-pratica" note="o que fez no cargo">
              <ol className="divide-y divide-line">
                {member.inPractice.map((item) => (
                  <li key={`${item.date}-${item.url}`} className="grid gap-1 py-3 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4">
                    <span className="font-mono text-xs font-bold capitalize text-muted">
                      <time dateTime={item.date}>{monthOf(item.date)}</time>
                    </span>
                    <span className="leading-relaxed">
                      {item.text}{" "}
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="whitespace-nowrap font-mono text-xs text-link underline"
                      >
                        {item.sourceLabel ?? "Fonte"} ↗<span className="sr-only"> (abre num novo separador)</span>
                      </a>
                    </span>
                  </li>
                ))}
              </ol>
              {member.inPractice.some((item) => item.aiGenerated) && (
                <p className="mt-2 font-mono text-[11px] text-muted">{AI_FROM_NEWS}</p>
              )}
            </Section>
          )}

          <WhoIs name={member.name} sentences={summary.sentences} />
          {FEATURES.record && path && <RecordsBox records={path.records} kind="government" id={member.id} />}

          {member.bio.length > 0 && (
            <Section title="Biografia">
              <div className="max-w-3xl space-y-3 leading-relaxed">
                {member.bio.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
              <p className="mt-3 font-mono text-xs text-muted">Texto oficial do portal do Governo · não editado.</p>
            </Section>
          )}

          {path && (path.path.length > 0 || path.currentRoles.length > 0 || path.otherRoles.length > 0) && (
            <Section title="Percurso" id="percurso">
              <CareerPath path={path} here="government" />
            </Section>
          )}

          {member.positions.length > 0 && (
            <Section title="Cargos no Governo">
              <ul className="space-y-2">
                {member.positions.map((position) => (
                  <li
                    key={`${position.title}-${position.startDate}`}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-l-4 border-line px-4 py-3"
                    style={{ borderLeftColor: position.endDate ? "var(--line)" : color }}
                  >
                    <span className="font-bold">
                      {position.url ? (
                        <a href={position.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {position.title}
                          <span className="sr-only"> (abre num novo separador)</span>
                        </a>
                      ) : (
                        position.title
                      )}
                    </span>
                    <span className="font-mono text-xs text-muted">
                      {formatDate(position.startDate)} – {position.endDate ? formatDate(position.endDate) : "atualidade"}
                      {position.government && ` · ${position.government.toUpperCase()}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="Nas notícias">
            {member.articles.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
                Sem notícias recentes com o nome completo.
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-2xl border border-line">
                {member.articles.map((article) => (
                  <li key={article.id} className="px-4 py-3">
                    <p className="font-mono text-[11px] text-muted">
                      <span className="font-bold text-ink">{article.source}</span> · {formatDate(article.publishedAt)}
                    </p>
                    <Link href={`/article/${article.id}`} className="font-bold leading-snug hover:underline">
                      {article.title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 flex items-start gap-2 font-mono text-xs text-muted">
              <span
                aria-hidden="true"
                className="flex size-4 shrink-0 items-center justify-center rounded-full border border-line text-[10px]"
              >
                i
              </span>
              Contamos só as notícias com o nome completo. Podem faltar as que dizem apenas o apelido ou o cargo.
            </p>
          </Section>
        </div>

        <aside
          aria-label={`Sobre ${member.name}`}
          className="flex flex-col gap-4 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:overflow-x-hidden xl:overscroll-contain no-scrollbar"
        >
          <section aria-labelledby="ficha" className="rounded-2xl border border-line p-4">
            <h2 id="ficha" className="mb-3 font-mono text-xs font-bold uppercase tracking-widest">
              Ficha
            </h2>
            <dl className="space-y-2.5 text-sm">
              {current && <Fact label="Cargo">{current.title}</Fact>}
              {governmentName && <Fact label="Governo">{governmentName}</Fact>}
              {since && <Fact label={member.inOffice ? "No Governo desde" : "Entrou no Governo"}>{formatLongDate(since)}</Fact>}
              <Fact label="Partido">
                {party ? (
                  <span className="flex items-center gap-2">
                    <span className="flex size-5 items-center justify-center overflow-hidden rounded-full border border-line bg-white">
                      <PartyLogo slug={party.slug} acronym={party.acronym} size={16} />
                    </span>
                    {tidyName(party.name)}
                  </span>
                ) : member.independent ? (
                  "Independente"
                ) : (
                  <span className="text-muted">Não indicado</span>
                )}
                {party && member.partySource === "curated" && (
                  <span className="mt-0.5 block font-mono text-[10px] text-muted">filiação pública, não indicada pelo Governo</span>
                )}
              </Fact>
            </dl>
          </section>

          {member.links.length > 0 && (
            <section aria-labelledby="canais" className="rounded-2xl border border-line p-4">
              <h2 id="canais" className="mb-3 font-mono text-xs font-bold uppercase tracking-widest">
                Ligações
              </h2>
              <ul className="flex flex-wrap gap-2">
                {member.links.map((link) => (
                  <li key={link.url}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block rounded-full border border-line px-3 py-1 font-mono text-xs font-bold hover:bg-surface"
                    >
                      {link.network} ↗<span className="sr-only"> (abre num novo separador)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {member.inOffice && (
            <section aria-labelledby="perguntas" className="rounded-2xl border border-line p-4">
              <h2 id="perguntas" className="mb-1 font-mono text-xs font-bold uppercase tracking-widest text-[color:var(--stage-debate)]">
                Perguntas rápidas
              </h2>
              {quickQuestions(kind, member.gender).map((item, index) => (
                <details key={item.question} open={index < 2} className="border-b border-line py-2.5 last:border-0">
                  <summary className="cursor-pointer text-sm font-bold">{item.question}</summary>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.answer}</p>
                </details>
              ))}
            </section>
          )}

          {/* Only the Prime Minister's post is explained so far: it's where every Government starts. */}
          {ROLE_PATHS.prime_minister && (
            <Link href={ROLE_PATHS.prime_minister} className="flex flex-col gap-0.5 rounded-2xl border border-line p-4 hover:bg-surface">
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted">Aprende mais</span>
              <span className="font-bold">O que faz o Primeiro-Ministro? →</span>
            </Link>
          )}

          <p className="font-mono text-[11px] leading-relaxed text-muted">
            Fontes: portal do Governo (portugal.gov.pt){path ? ", Assembleia da República e Presidência" : ""}.
            {government?.updatedAt && ` Atualizado a ${formatDate(government.updatedAt)}.`}
          </p>
        </aside>
      </div>
    </article>
  );
}

function Chip({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5"
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)` }}
    >
      {children}
    </span>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-mono text-[10px] uppercase tracking-widest text-muted">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function PersonChip({ person, wide = false }: { person: GovernmentMember; wide?: boolean }) {
  return (
    <Link
      href={`/governo/${person.id}`}
      className={`flex items-center gap-2.5 rounded-xl border border-line bg-paper px-3 py-2 hover:bg-surface ${wide ? "w-full" : ""}`}
    >
      <GovernmentPortrait name={person.name} photoUrl={person.photoUrl} size="xs" />
      <span className="min-w-0">
        <span className="block text-sm font-bold leading-snug">{person.name}</span>
        <span className="block text-xs leading-snug text-muted">{person.summary ?? person.title}</span>
      </span>
    </Link>
  );
}

function Section({ title, id, note, children }: { title: string; id?: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-10 scroll-mt-20">
      <h2 className="mb-3 border-b-2 border-ink pb-2 font-mono text-sm font-bold uppercase tracking-widest">
        {title}
        {note && <span className="font-normal normal-case tracking-normal text-muted"> · {note}</span>}
      </h2>
      {children}
    </section>
  );
}
