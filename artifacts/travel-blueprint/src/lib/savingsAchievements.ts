// Pure helpers for the Live Savings Tracker's motivational layer:
// milestones, streaks, and the achievement-badge list.
import { startOfWeek } from "date-fns";
import type { SavingsEntry } from "@/lib/api";

export type MilestoneId = "p25" | "p50" | "p75" | "p100";

export const MILESTONES: ReadonlyArray<{
  id: MilestoneId;
  pct: number;
  label: string;
  subtitle: string;
}> = [
  { id: "p25", pct: 25, label: "25% funded", subtitle: "Quarter of the way there." },
  { id: "p50", pct: 50, label: "Halfway there", subtitle: "Half of your trip is paid for." },
  { id: "p75", pct: 75, label: "Three-quarters", subtitle: "The home stretch begins." },
  { id: "p100", pct: 100, label: "Fully funded", subtitle: "Your whole trip is covered." },
];

/**
 * Number of consecutive ISO-Monday weeks (ending with the most recently
 * active week) that contain at least one positive deposit. Returns 0 when
 * no deposits exist, or when neither the current nor previous week has
 * activity — so the streak doesn't break the moment Monday rolls over
 * before the user logs that week's deposit.
 */
export function computeWeeklyStreak(
  entries: ReadonlyArray<SavingsEntry>,
  now: Date = new Date(),
): number {
  if (entries.length === 0) return 0;
  const wkStart = (d: Date) => startOfWeek(d, { weekStartsOn: 1 }).getTime();
  const ms = 7 * 24 * 60 * 60 * 1000;

  const weeks = new Set<number>();
  for (const e of entries) {
    if (e.amount <= 0) continue;
    weeks.add(wkStart(new Date(e.createdAt)));
  }
  if (weeks.size === 0) return 0;

  // Pick a "starting" week. Prefer the current week if it has a deposit;
  // otherwise allow last week so the streak survives the early-week gap.
  const currentWeek = wkStart(now);
  let cursor: number;
  if (weeks.has(currentWeek)) cursor = currentWeek;
  else if (weeks.has(currentWeek - ms)) cursor = currentWeek - ms;
  else return 0;

  let count = 0;
  while (weeks.has(cursor)) {
    count++;
    cursor -= ms;
  }
  return count;
}

export type Pace = "ahead" | "on" | "behind" | "no_pace";

export type Achievement = {
  id: string;
  label: string;
  description: string;
  earned: boolean;
};

/**
 * Build the achievement badge list, in display order. Always returns the
 * same length so the grid is stable as the user makes progress; earned vs
 * locked is just a styling concern.
 */
export function buildAchievements(args: {
  pctFunded: number;
  pace: Pace;
  entries: ReadonlyArray<SavingsEntry>;
  streak: number;
}): Achievement[] {
  const { pctFunded, pace, entries, streak } = args;
  const hasFirst = entries.some((e) => e.amount > 0);

  const paceEarned = pace === "on" || pace === "ahead";
  const paceLabel = pace === "ahead" ? "Ahead of schedule" : "On pace";

  const streakLabel = streak >= 2 ? `${streak}-week streak` : "2-week streak";

  return [
    {
      id: "first",
      label: "First deposit",
      description: "Recorded your first contribution.",
      earned: hasFirst,
    },
    {
      id: "p25",
      label: "25% funded",
      description: "Quarter of the way there.",
      earned: pctFunded >= 25,
    },
    {
      id: "p50",
      label: "Halfway there",
      description: "Half the trip is paid for.",
      earned: pctFunded >= 50,
    },
    {
      id: "pace",
      label: paceLabel,
      description:
        pace === "ahead"
          ? "You're saving faster than planned."
          : pace === "on"
            ? "Tracking right on your plan."
            : "Stay on pace to unlock this.",
      earned: paceEarned,
    },
    {
      id: "p75",
      label: "Three-quarters",
      description: "Three quarters funded.",
      earned: pctFunded >= 75,
    },
    {
      id: "streak",
      label: streakLabel,
      description: "Two or more consecutive weeks of deposits.",
      earned: streak >= 2,
    },
    {
      id: "p100",
      label: "Fully funded",
      description: "The whole trip is paid for.",
      earned: pctFunded >= 100,
    },
  ];
}
