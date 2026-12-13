import { getBudgets, type BudgetYear } from "@/lib/api/budget";
import { ApiError } from "@/lib/api/client";

/**
 * The Budgets we have and which is current: the newest with amendment proposals (the one being, or last, voted); null
 * without any. `strict`: the API failing (other than not serving Budgets, 404) throws, so a year's page doesn't read as missing.
 */
export async function loadBudgets({ strict = false } = {}): Promise<{ years: BudgetYear[]; current: BudgetYear } | null> {
  const budgets = await getBudgets().catch((error: unknown) => {
    if (strict && !(error instanceof ApiError && error.status === 404)) throw error;
    return null;
  });
  const years = budgets?.items ?? [];
  const current = currentBudget(years);
  return current ? { years, current } : null;
}

/** The Budget /orcamento shows: the newest with amendment proposals, else the newest. */
export const currentBudget = (years: BudgetYear[]): BudgetYear | undefined => years.find((item) => item.proposals > 0) ?? years[0];
