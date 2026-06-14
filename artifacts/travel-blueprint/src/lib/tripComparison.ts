// Trip Comparison engine — turns two saved trips + the user's preference survey
// into a financially reasoned recommendation. This is deliberately NOT a
// "cheapest wins" heuristic: it blends each trip's real saved-trip metrics
// (cost, your share, what's left to save, time runway, monthly pace,
// affordability) with weights derived from the survey answers, so the
// recommendation reflects what the user actually cares about.

import { differenceInCalendarDays, differenceInMonths } from "date-fns";
import type { TripFormData } from "./schema";
import { calculateTripFinances, sharingApplies, type RealityCheck } from "./calculations";
import type { SavingsState } from "./api";

/* ------------------------------------------------------------------ */
/* Survey                                                              */
/* ------------------------------------------------------------------ */

export type ComparePriority =
  | "lowest_cost"
  | "easiest_to_save"
  | "best_value"
  | "lowest_stress";

export type CompareAggressiveness = "not" | "somewhat" | "very";
export type CompareTiming = "sooner" | "more_time" | "no_preference";
export type CompareLeftover = "very" | "somewhat" | "not";

export interface CompareAnswers {
  /** Q1 — what matters most when choosing between trips. */
  priority: ComparePriority;
  /** Q2 — comfort with aggressive month-to-month saving. */
  aggressiveness: CompareAggressiveness;
  /** Q3 — traveling sooner vs. more runway to save. */
  timing: CompareTiming;
  /** Q4 — importance of money left over after the trip is funded. */
  leftover: CompareLeftover;
}

export const DEFAULT_COMPARE_ANSWERS: CompareAnswers = {
  priority: "easiest_to_save",
  aggressiveness: "somewhat",
  timing: "no_preference",
  leftover: "somewhat",
};

/* ------------------------------------------------------------------ */
/* Per-trip metrics                                                    */
/* ------------------------------------------------------------------ */

export interface TripMetrics {
  id: string;
  title: string;
  destination: string;
  startDate: Date;
  tripLength: number;
  travelers: number;
  /** Full group cost (incl. emergency buffer). */
  totalCost: number;
  /** The user's even split of the total (= total for solo trips). */
  estimatedShare: number;
  /** Amount already saved (live savings balance, falling back to the form). */
  saved: number;
  /** Personal goal still unfunded = max(0, share − saved). */
  leftToSave: number;
  daysUntil: number;
  monthsUntil: number;
  /** Required monthly pace to fund the remaining personal share in time. */
  monthlySavingsNeeded: number;
  /** Per-person daily spending allowance while traveling. */
  dailyBudget: number;
  /** Optional monthly income captured on the trip (for affordability). */
  monthlyIncome: number | null;
  /** 0–100, higher = the monthly pace is easier to sustain. */
  affordabilityScore: number;
  /** Personal financial-pressure level for this trip. */
  pressure: RealityCheck;
}

export interface TripInput {
  id: string;
  title: string;
  data: TripFormData;
  savings?: SavingsState | null;
}

/** Personal pressure level, mirroring calculations.ts but on the user's share. */
function personalPressure(
  monthlySavingsNeeded: number,
  leftToSave: number,
  income: number | null,
): RealityCheck {
  if (leftToSave <= 0) return "funded";
  if (income && income > 0) {
    const pct = monthlySavingsNeeded / income;
    if (pct < 0.1) return "affordable";
    if (pct < 0.25) return "stretch";
    return "high_pressure";
  }
  if (monthlySavingsNeeded <= 300) return "affordable";
  if (monthlySavingsNeeded <= 750) return "stretch";
  return "high_pressure";
}

export function computeTripMetrics(input: TripInput): TripMetrics {
  const { data } = input;
  const stats = calculateTripFinances(data);
  const today = new Date();

  const estimatedShare = sharingApplies(data)
    ? stats.totalCost / data.travelers
    : stats.totalCost;

  const saved = Math.max(
    0,
    input.savings?.currentAmount ?? data.amountSaved ?? 0,
  );
  const leftToSave = Math.max(0, estimatedShare - saved);

  const monthsUntil = Math.max(0, differenceInMonths(data.startDate, today));
  const daysUntil = Math.max(1, differenceInCalendarDays(data.startDate, today));

  const monthlySavingsNeeded =
    monthsUntil > 0 ? leftToSave / monthsUntil : leftToSave;

  const income =
    data.monthlyIncome && data.monthlyIncome > 0 ? data.monthlyIncome : null;

  // Affordability: how comfortably the required monthly pace fits. With income
  // we judge it as a share of income (≥30% is brutal); without income we fall
  // back to an absolute scale (≥$1,000/mo is brutal).
  let affordabilityScore: number;
  if (leftToSave <= 0) {
    affordabilityScore = 100;
  } else if (income) {
    const ratio = monthlySavingsNeeded / income;
    affordabilityScore = clamp(100 * (1 - ratio / 0.3), 0, 100);
  } else {
    affordabilityScore = clamp(100 * (1 - monthlySavingsNeeded / 1000), 0, 100);
  }

  return {
    id: input.id,
    title: input.title,
    destination: data.destination,
    startDate: data.startDate,
    tripLength: data.tripLength,
    travelers: data.travelers,
    totalCost: stats.totalCost,
    estimatedShare,
    saved,
    leftToSave,
    daysUntil,
    monthsUntil,
    monthlySavingsNeeded,
    dailyBudget: sharingApplies(data)
      ? stats.dailyAllowancePerPerson
      : stats.dailyAllowance,
    monthlyIncome: income,
    affordabilityScore,
    pressure: personalPressure(monthlySavingsNeeded, leftToSave, income),
  };
}

/* ------------------------------------------------------------------ */
/* Scoring                                                             */
/* ------------------------------------------------------------------ */

type Dimension =
  | "share"
  | "totalCost"
  | "monthly"
  | "affordability"
  | "time"
  | "leftover";

interface Weights {
  share: number;
  totalCost: number;
  monthly: number;
  affordability: number;
  time: number;
  leftover: number;
}

const BASE_WEIGHTS: Weights = {
  share: 1,
  totalCost: 1,
  monthly: 1,
  affordability: 1,
  time: 0.5,
  leftover: 0.5,
};

type TimeDirection = "sooner" | "more" | "none";

function deriveWeights(answers: CompareAnswers): {
  weights: Weights;
  timeDir: TimeDirection;
} {
  const w: Weights = { ...BASE_WEIGHTS };

  switch (answers.priority) {
    case "lowest_cost":
      w.share += 2;
      w.totalCost += 2;
      break;
    case "easiest_to_save":
      w.monthly += 2.5;
      w.affordability += 1;
      break;
    case "best_value":
      w.share += 1;
      w.affordability += 1;
      w.time += 1;
      break;
    case "lowest_stress":
      w.affordability += 2.5;
      w.monthly += 1;
      break;
  }

  switch (answers.aggressiveness) {
    case "not":
      w.monthly += 2;
      w.affordability += 1;
      break;
    case "somewhat":
      w.monthly += 1;
      break;
    case "very":
      w.monthly = Math.max(0, w.monthly - 0.5);
      break;
  }

  let timeDir: TimeDirection = "none";
  if (answers.timing === "sooner") {
    timeDir = "sooner";
    w.time += 2;
  } else if (answers.timing === "more_time") {
    timeDir = "more";
    w.time += 2;
  } else {
    w.time = 0;
  }

  switch (answers.leftover) {
    case "very":
      w.affordability += 1.5;
      w.leftover += 2;
      break;
    case "somewhat":
      w.leftover += 1;
      break;
    case "not":
      w.leftover = 0;
      break;
  }

  return { weights: w, timeDir };
}

/**
 * Normalize a list of values to 0..1 where 1 is best. `lowerBetter` flips the
 * direction. When all values are equal we return 0.5 (neutral) so an identical
 * dimension neither helps nor hurts either trip.
 */
function normalize(values: number[], lowerBetter: boolean): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return values.map(() => 0.5);
  return values.map((v) => {
    const t = (v - min) / (max - min); // 0 at min, 1 at max
    return lowerBetter ? 1 - t : t;
  });
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export interface ComparisonRow {
  label: string;
  /** Display values, index-aligned with the trips passed in. */
  values: string[];
  /** Index of the trip that "wins" this row, or null when it's a tie / N/A. */
  bestIndex: number | null;
}

export interface RankedTrip {
  metrics: TripMetrics;
  /** Financial Fit Score, 1–100. */
  fitScore: number;
  /** Internal preference-match score, 0..1 (used for ranking). */
  relativeScore: number;
}

export interface ComparisonResult {
  ranked: RankedTrip[];
  recommended: RankedTrip;
  runnerUp: RankedTrip;
  badge: string;
  explanation: string;
  rows: ComparisonRow[];
  /**
   * Trip ids in the original input order. `rows[].values` and `rows[].bestIndex`
   * are aligned to this order (ranking may reorder the trips for display).
   */
  order: string[];
}

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, n));

const PRESSURE_LABEL: Record<RealityCheck, string> = {
  funded: "Fully funded",
  affordable: "Low",
  stretch: "Moderate",
  high_pressure: "High",
};

function titleCase(s: string): string {
  return s.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

/**
 * Score and rank trips against the survey. Expects exactly two trips but is
 * written generically. The recommended trip is the one with the highest
 * Financial Fit Score.
 */
export function computeComparison(
  metrics: TripMetrics[],
  answers: CompareAnswers,
): ComparisonResult {
  if (metrics.length < 2) {
    throw new Error("computeComparison requires at least two trips");
  }

  const { weights, timeDir } = deriveWeights(answers);

  const shareN = normalize(metrics.map((m) => m.estimatedShare), true);
  const totalN = normalize(metrics.map((m) => m.totalCost), true);
  const monthlyN = normalize(metrics.map((m) => m.monthlySavingsNeeded), true);
  const affordN = normalize(metrics.map((m) => m.affordabilityScore), false);
  // Leftover money after the saving burden ≈ lower monthly pace is better.
  const leftoverN = normalize(metrics.map((m) => m.monthlySavingsNeeded), true);
  // Time: "sooner" prefers fewer days; "more" prefers more runway.
  const timeN =
    timeDir === "none"
      ? metrics.map(() => 0.5)
      : normalize(metrics.map((m) => m.daysUntil), timeDir === "sooner");

  const perDim: Record<Dimension, number[]> = {
    share: shareN,
    totalCost: totalN,
    monthly: monthlyN,
    affordability: affordN,
    time: timeN,
    leftover: leftoverN,
  };

  const totalWeight =
    weights.share +
    weights.totalCost +
    weights.monthly +
    weights.affordability +
    weights.time +
    weights.leftover;

  const ranked: RankedTrip[] = metrics.map((m, i) => {
    const weighted =
      weights.share * perDim.share[i] +
      weights.totalCost * perDim.totalCost[i] +
      weights.monthly * perDim.monthly[i] +
      weights.affordability * perDim.affordability[i] +
      weights.time * perDim.time[i] +
      weights.leftover * perDim.leftover[i];
    const relativeScore = totalWeight > 0 ? weighted / totalWeight : 0.5;

    // Absolute "manageability" so the score reads as an honest /100, not just a
    // relative ranking: funded/affordable trips score higher in their own right.
    const absolute = m.affordabilityScore / 100;

    const fitScore = Math.round(
      clamp(35 + 50 * relativeScore + 15 * absolute, 1, 100),
    );

    return { metrics: m, fitScore, relativeScore };
  });

  ranked.sort((a, b) => b.fitScore - a.fitScore || b.relativeScore - a.relativeScore);
  const recommended = ranked[0];
  const runnerUp = ranked[1];

  const badge = pickBadge(answers, recommended, runnerUp, perDim, weights, metrics);
  const explanation = buildExplanation(recommended, runnerUp);
  const rows = buildRows(metrics);
  const order = metrics.map((m) => m.id);

  return { ranked, recommended, runnerUp, badge, explanation, rows, order };
}

function pickBadge(
  answers: CompareAnswers,
  recommended: RankedTrip,
  runnerUp: RankedTrip,
  perDim: Record<Dimension, number[]>,
  weights: Weights,
  metrics: TripMetrics[],
): string {
  if (answers.priority === "best_value") return "Best Value";

  const wi = metrics.findIndex((m) => m.id === recommended.metrics.id);
  const ri = metrics.findIndex((m) => m.id === runnerUp.metrics.id);

  // The deciding dimension = where the winner's weighted advantage is largest.
  const dims: Dimension[] = [
    "share",
    "totalCost",
    "monthly",
    "affordability",
    "time",
    "leftover",
  ];
  let best: Dimension = "monthly";
  let bestMargin = -Infinity;
  for (const d of dims) {
    const margin = weights[d] * (perDim[d][wi] - perDim[d][ri]);
    if (margin > bestMargin) {
      bestMargin = margin;
      best = d;
    }
  }

  switch (best) {
    case "share":
    case "totalCost":
      return "Best Financial Choice";
    case "monthly":
    case "leftover":
      return "Easiest to Save For";
    case "affordability":
      return "Lowest Financial Stress";
    case "time":
      return answers.timing === "sooner" ? "Best Timing" : "More Time to Save";
    default:
      return "Best Financial Choice";
  }
}

function buildExplanation(recommended: RankedTrip, runnerUp: RankedTrip): string {
  const w = recommended.metrics;
  const l = runnerUp.metrics;
  const name = titleCase(w.destination);
  const other = titleCase(l.destination);

  const reasons: string[] = [];
  if (w.estimatedShare < l.estimatedShare) {
    reasons.push(
      `your share is ${usd(l.estimatedShare - w.estimatedShare)} lower (${usd(w.estimatedShare)} vs ${usd(l.estimatedShare)})`,
    );
  }
  if (w.monthlySavingsNeeded < l.monthlySavingsNeeded - 1) {
    reasons.push(
      `you'd only need ${usd(w.monthlySavingsNeeded)}/mo to stay on track instead of ${usd(l.monthlySavingsNeeded)}/mo`,
    );
  }
  if (w.daysUntil > l.daysUntil + 14) {
    reasons.push("it leaves you more runway to save before departure");
  } else if (w.daysUntil < l.daysUntil - 14) {
    reasons.push("it gets you traveling sooner");
  }
  if (
    w.pressure !== l.pressure &&
    PRESSURE_LABEL[w.pressure] !== PRESSURE_LABEL[l.pressure] &&
    reasons.length < 3
  ) {
    reasons.push(
      `its financial pressure is ${PRESSURE_LABEL[w.pressure].toLowerCase()}, not ${PRESSURE_LABEL[l.pressure].toLowerCase()}`,
    );
  }

  let body: string;
  if (reasons.length === 0) {
    body = `Both trips are a close match, but ${name} edges ahead on the factors you cared about most.`;
  } else {
    const trimmed = reasons.slice(0, 3);
    const joined =
      trimmed.length === 1
        ? trimmed[0]
        : `${trimmed.slice(0, -1).join(", ")} and ${trimmed[trimmed.length - 1]}`;
    body = `Compared with ${other}, ${joined}.`;
  }

  return `Based on your saved numbers and what you told us, ${name} is the smarter financial pick. ${body}`;
}

function buildRows(metrics: TripMetrics[]): ComparisonRow[] {
  const rowDef: {
    label: string;
    value: (m: TripMetrics) => string;
    raw: (m: TripMetrics) => number;
    lowerBetter: boolean;
  }[] = [
    {
      label: "Total trip cost",
      value: (m) => usd(m.totalCost),
      raw: (m) => m.totalCost,
      lowerBetter: true,
    },
    {
      label: "Your estimated share",
      value: (m) => usd(m.estimatedShare),
      raw: (m) => m.estimatedShare,
      lowerBetter: true,
    },
    {
      label: "Saved so far",
      value: (m) => usd(m.saved),
      raw: (m) => m.saved,
      lowerBetter: false,
    },
    {
      label: "Left to save",
      value: (m) => usd(m.leftToSave),
      raw: (m) => m.leftToSave,
      lowerBetter: true,
    },
    {
      label: "Monthly savings needed",
      value: (m) => usd(m.monthlySavingsNeeded) + "/mo",
      raw: (m) => m.monthlySavingsNeeded,
      lowerBetter: true,
    },
    {
      label: "Time until trip",
      value: (m) =>
        m.daysUntil >= 60
          ? `${Math.round(m.daysUntil / 30)} months`
          : `${m.daysUntil} days`,
      raw: (m) => m.daysUntil,
      lowerBetter: false, // more runway treated as the "better" cell by default
    },
    {
      label: "Daily budget / person",
      value: (m) => usd(m.dailyBudget),
      raw: (m) => m.dailyBudget,
      lowerBetter: false,
    },
    {
      label: "Financial pressure",
      value: (m) => PRESSURE_LABEL[m.pressure],
      raw: (m) => pressureRank(m.pressure),
      lowerBetter: true,
    },
  ];

  return rowDef.map((def) => {
    const raws = metrics.map(def.raw);
    const min = Math.min(...raws);
    const max = Math.max(...raws);
    let bestIndex: number | null = null;
    if (max !== min) {
      const target = def.lowerBetter ? min : max;
      bestIndex = raws.findIndex((r) => r === target);
    }
    return {
      label: def.label,
      values: metrics.map(def.value),
      bestIndex,
    };
  });
}

function pressureRank(p: RealityCheck): number {
  switch (p) {
    case "funded":
      return 0;
    case "affordable":
      return 1;
    case "stretch":
      return 2;
    case "high_pressure":
      return 3;
  }
}
