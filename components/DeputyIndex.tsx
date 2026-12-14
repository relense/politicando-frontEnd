import Link from "next/link";
import type { Parliament } from "@/lib/types";

/**
 * Every deputy, by party, as plain links: rendered on the server, so the 230 names are in the page's HTML for search
 * engines and anyone without scripts, whatever the map does. Folded away, so it doesn't push the page down.
 */
export function DeputyIndex({ parliament }: { parliament: Parliament }) {
  const byGroup = parliament.groups
    .map((group) => ({
      group,
      deputies: parliament.deputies.filter((deputy) => deputy.group === group.group).sort((a, b) => a.name.localeCompare(b.name, "pt-PT")),
    }))
    .filter((entry) => entry.deputies.length > 0);
  const listed = new Set(byGroup.flatMap((entry) => entry.deputies.map((deputy) => deputy.id)));
  const others = parliament.deputies.filter((deputy) => !listed.has(deputy.id)).sort((a, b) => a.name.localeCompare(b.name, "pt-PT"));
  if (parliament.deputies.length === 0) return null;
  return (
    <details className="mt-10 rounded-2xl border border-line p-4">
      <summary className="cursor-pointer font-bold">Lista dos {parliament.deputies.length} deputados, por partido</summary>
      <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ...byGroup.map((entry) => ({ key: entry.group.group, title: entry.group.party.acronym, deputies: entry.deputies })),
          ...(others.length > 0 ? [{ key: "outros", title: "Outros", deputies: others }] : []),
        ].map((entry, index) => (
          <section key={entry.key} aria-labelledby={`deputados-${index}`}>
            <h2 id={`deputados-${index}`} className="font-mono text-xs font-bold uppercase tracking-widest">
              {entry.title} <span className="font-normal text-muted">· {entry.deputies.length}</span>
            </h2>
            <ul className="mt-1 text-sm">
              {entry.deputies.map((deputy) => (
                <li key={deputy.id}>
                  <Link href={`/deputados/${deputy.id}`} className="hover:underline">
                    {deputy.name}
                  </Link>{" "}
                  <span className="text-muted">· {deputy.constituency}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}
