// "Can I Do Both?" engine — given the two trips already being compared, work out
// what it would take to fund BOTH on time. Reuses each trip's computed
// TripMetrics (no re-entry of costs) and projects monthly + weekly savings for
// the user's personal share, plus optional full-group totals.

import type { TripMetrics } from "./tripComparison";

export type SavingsDifficulty = "Easy" | "Moderate" | "Aggressive";

/** Per-trip savings projection (user share + full group). */
export interface TripBothShare {
  id: string;
  destination: string;
  daysUntil: number;
  /** Personal share still unfunded = max(0, share − saved). */
  leftToSave: number;
  monthlySavings: number;
  weeklySavings: number;
  fullyFunded: boolean;
  /** Full group cost still unfunded. */
  groupLeftToSave: number;
  groupMonthlySavings: number;
  groupWeeklySavings: number;
}

export interface CanDoBothResult {
  trips: [TripBothShare, TripBothShare];
  /** Combined monthly/weekly for the user's share across both trips. */
  combinedMonthly: number;
  combinedWeekly: number;
  /** Combined monthly/weekly for the full group across both trips. */
  combinedGroupMonthly: number;
  combinedGroupWeekly: number;
  difficulty: SavingsDifficulty;
  difficultyBlurb: string;
  insight: string;
  /** True when neither trip has anything left to save (both already funded). */
  allFunded: boolean;
  /** True when at least one trip is a group trip (totalCost > share). */
  hasGroup: boolean;
}

const DAYS_PER_MONTH = 30.44;

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, n));

function projectTrip(m: TripMetrics): TripBothShare {
  const monthsUntil = Math.max(m.daysUntil / DAYS_PER_MONTH, 1);
  const weeksUntil = Math.max(m.daysUntil / 7, 1);

  // Personal share.
  const leftToSave = Math.max(m.estimatedShare - m.saved, 0);
  // Full group: the only "already saved" figure we track is the user's own
  // logged savings, so we treat that as the group's progress so far.
  const groupLeftToSave = Math.max(m.totalCost - m.saved, 0);

  return {
    id: m.id,
    destination: m.destination,
    daysUntil: m.daysUntil,
    leftToSave,
    monthlySavings: leftToSave / monthsUntil,
    weeklySavings: leftToSave / weeksUntil,
    fullyFunded: leftToSave <= 0,
    groupLeftToSave,
    groupMonthlySavings: groupLeftToSave / monthsUntil,
    groupWeeklySavings: groupLeftToSave / weeksUntil,
  };
}

/**
 * Classify how hard it is to fund both trips on time:
 *  - Easy: low monthly burden relative to income (or absolute) and plenty of runway.
 *  - Moderate: manageable but requires consistency.
 *  - Aggressive: high monthly burden, or one trip departs very soon.
 */
function classifyDifficulty(
  combinedMonthly: number,
  income: number | null,
  soonestUnfundedDays: number | null,
  allFunded: boolean,
): SavingsDifficulty {
  if (allFunded) return "Easy";
  // A trip departing within ~30 days while still unfunded makes this aggressive
  // regardless of the monthly figure.
  if (soonestUnfundedDays !== null && soonestUnfundedDays < 30) {
    return "Aggressive";
  }
  let level: 0 | 1 | 2;
  if (income && income > 0) {
    const ratio = combinedMonthly / income;
    level = ratio < 0.15 ? 0 : ratio < 0.3 ? 1 : 2;
  } else {
    level = combinedMonthly <= 400 ? 0 : combinedMonthly <= 900 ? 1 : 2;
  }
  return level === 0 ? "Easy" : level === 1 ? "Moderate" : "Aggressive";
}

const DIFFICULTY_BLURB: Record<SavingsDifficulty, string> = {
  Easy: "Very comfortable. You're well within a relaxed saving pace.",
  Moderate:
    "Achievable with consistency. You have enough time to stay on track.",
  Aggressive:
    "Ambitious — you'll need to save consistently and start now to fund both in time.",
};

export function computeCanDoBoth(
  a: TripMetrics,
  b: TripMetrics,
): CanDoBothResult {
  const t1 = projectTrip(a);
  const t2 = projectTrip(b);

  const combinedMonthly = t1.monthlySavings + t2.monthlySavings;
  const combinedWeekly = t1.weeklySavings + t2.weeklySavings;
  const combinedGroupMonthly = t1.groupMonthlySavings + t2.groupMonthlySavings;
  const combinedGroupWeekly = t1.groupWeeklySavings + t2.groupWeeklySavings;

  const allFunded = t1.fullyFunded && t2.fullyFunded;
  const hasGroup =
    a.totalCost > a.estimatedShare + 1 || b.totalCost > b.estimatedShare + 1;

  const incomes = [a.monthlyIncome, b.monthlyIncome].filter(
    (n): n is number => typeof n === "number" && n > 0,
  );
  const income = incomes.length ? Math.max(...incomes) : null;

  const unfundedDays = [t1, t2]
    .filter((t) => !t.fullyFunded)
    .map((t) => t.daysUntil);
  const soonestUnfundedDays = unfundedDays.length
    ? Math.min(...unfundedDays)
    : null;

  const difficulty = classifyDifficulty(
    combinedMonthly,
    income,
    soonestUnfundedDays,
    allFunded,
  );

  const difficultyBlurb = allFunded
    ? "Both trips are already funded. You're all set!"
    : DIFFICULTY_BLURB[difficulty];

  const insight = allFunded
    ? "Both trips are fully funded — no further saving needed before departure."
    : `If you save at least ${usd(combinedWeekly)} per week, you'll be on track to fully fund both trips before departure.`;

  return {
    trips: [t1, t2],
    combinedMonthly,
    combinedWeekly,
    combinedGroupMonthly,
    combinedGroupWeekly,
    difficulty,
    difficultyBlurb,
    insight,
    allFunded,
    hasGroup,
  };
}
