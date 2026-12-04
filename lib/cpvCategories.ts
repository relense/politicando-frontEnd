import { formatPercent } from "@/lib/format";

/**
 * What a contract buys, in a few categories a reader knows, from the main CPV's division (its first 2 digits). Edit
 * the categories here: every page that groups contracts by what they buy reads this list. Any other division is
 * "Outros"; a contract without a CPV is "Sem classificação".
 */
export const CPV_CATEGORIES: readonly { label: string; divisions: readonly string[] }[] = [
  { label: "Software e licenças", divisions: ["48"] },
  { label: "Serviços informáticos", divisions: ["72"] },
  { label: "Equipamento informático e telecomunicações", divisions: ["30", "32"] },
  { label: "Obras e construção", divisions: ["45", "71"] },
  { label: "Saúde e material médico", divisions: ["33", "85"] },
  { label: "Manutenção e reparação", divisions: ["50"] },
  { label: "Consultoria e serviços a empresas", divisions: ["73", "79"] },
  { label: "Transportes e veículos", divisions: ["34", "60"] },
  { label: "Energia e combustíveis", divisions: ["09", "65"] },
];

export const OTHER = "Outros";
export const UNCLASSIFIED = "Sem classificação";

export type CategoryTotal = { label: string; count: number; total: number };

/** The category a CPV division falls in. */
export const cpvCategory = (division: string | null): string =>
  division === null ? UNCLASSIFIED : (CPV_CATEGORIES.find((category) => category.divisions.includes(division))?.label ?? OTHER);

/** Totals by division, as totals by category: biggest value first, "Outros" and "Sem classificação" last. */
export function cpvCategories(items: readonly { division: string | null; count: number; total: number }[]): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>();
  for (const item of items) {
    const label = cpvCategory(item.division);
    const entry = totals.get(label) ?? { label, count: 0, total: 0 };
    entry.count += item.count;
    entry.total += item.total;
    totals.set(label, entry);
  }
  const rest = (label: string) => (label === OTHER ? 1 : label === UNCLASSIFIED ? 2 : 0);
  return [...totals.values()].sort((a, b) => rest(a.label) - rest(b.label) || b.total - a.total);
}

/** "A maior parte do valor (70%) foi para Software e licenças.": only when one named category has more than half. */
export function mostValue(categories: readonly CategoryTotal[]): string | null {
  const all = categories.reduce((sum, item) => sum + item.total, 0);
  const top = categories.reduce<CategoryTotal | null>((best, item) => (!best || item.total > best.total ? item : best), null);
  if (!top || all <= 0 || top.label === OTHER || top.label === UNCLASSIFIED || top.total * 2 <= all) return null;
  const value = (top.total / all) * 100;
  // Whole percents, as the sentence reads; just over half keeps a decimal, so it never says "50%".
  const percent = Math.round(value) > 50 ? `${Math.round(value)}%` : formatPercent(value);
  return `A maior parte do valor (${percent}) foi para ${top.label}.`;
}
