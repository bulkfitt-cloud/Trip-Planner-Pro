import { differenceInMonths, differenceInCalendarDays, subMonths, subWeeks } from "date-fns";
import { TripFormData } from "./schema";

export type RealityCheck =
  | "funded"
  | "affordable"
  | "manageable"
  | "stretch"
  | "high_pressure";

export interface PressureAssessment {
  level: RealityCheck;
  /** True when the rating had to be estimated because no income was given. */
  isEstimate: boolean;
}

/**
 * Single source of truth for the financial-pressure / affordability rating.
 *
 * With income: judged as the share of monthly income the required savings
 * pace consumes — ≤10% Affordable, ≤20% Manageable, ≤30% Stretch, >30%
 * High Pressure.
 *
 * Without income: an ESTIMATE that weighs the required monthly pace against
 * how much planning runway remains (more months = more forgiving thresholds),
 * never a fixed dollar cliff.
 */
export function classifyPressure(
  remainingNeeded: number,
  monthlySavingsNeeded: number,
  income: number | null,
  monthsUntil: number,
): PressureAssessment {
  if (remainingNeeded <= 0) return { level: "funded", isEstimate: false };
  if (income && income > 0) {
    const pct = monthlySavingsNeeded / income;
    if (pct <= 0.10) return { level: "affordable", isEstimate: false };
    if (pct <= 0.20) return { level: "manageable", isEstimate: false };
    if (pct <= 0.30) return { level: "stretch", isEstimate: false };
    return { level: "high_pressure", isEstimate: false };
  }
  // No income given — scale dollar thresholds by planning runway so a longer
  // timeline earns more forgiving bands (6 months of runway = baseline).
  const runwayScale = Math.min(2, Math.max(0.5, monthsUntil / 6));
  if (monthlySavingsNeeded <= 300 * runwayScale)
    return { level: "affordable", isEstimate: true };
  if (monthlySavingsNeeded <= 600 * runwayScale)
    return { level: "manageable", isEstimate: true };
  if (monthlySavingsNeeded <= 1000 * runwayScale)
    return { level: "stretch", isEstimate: true };
  return { level: "high_pressure", isEstimate: true };
}

export interface ExpenseCategory {
  name: string;
  value: number;
  color: string;
  formula: string;
}

export interface CategoryProgress {
  name: string;
  total: number;
  paid: number;
  remaining: number;
  pct: number;
  color: string;
}

export interface BookingMilestone {
  label: string;
  description: string;
  date: Date;
  type: "track" | "book" | "plan" | "review";
  paid?: boolean;
  paidLabel?: string;
}

/**
 * Whether the "your share" split (group total ÷ travelers) applies for this
 * trip. True only when the user is splitting costs AND there is more than one
 * traveler. When false, the entered totals already represent the user's own
 * full cost, so "your share" equals the group total.
 */
export function sharingApplies(
  data: Pick<TripFormData, "splitCosts" | "travelers">,
): boolean {
  return data.splitCosts !== false && Number(data.travelers) > 1;
}

export function getEffectiveCosts(data: TripFormData) {
  // Currency/count fields can arrive as raw strings when read from a live
  // react-hook-form watch (before zod coercion on submit), so coerce defensively
  // to keep all arithmetic numeric and avoid string concatenation.
  const n = (v: unknown) => Number(v) || 0;
  const travelers = n(data.travelers);
  const tripLength = n(data.tripLength);

  const flights = data.flightPerPerson
    ? n(data.flightCost) * travelers
    : n(data.flightCost);
  const lodging = data.lodgingPerNight
    ? n(data.lodgingCost) * tripLength
    : n(data.lodgingCost);
  const food = data.foodPerDay !== false
    ? n(data.foodCostPerDay) * tripLength * travelers
    : n(data.foodCostPerDay);
  const transportation = data.transportationPerPerson
    ? n(data.transportationCost) * travelers
    : n(data.transportationCost);
  const activities = data.activitiesPerPerson
    ? n(data.activitiesCost) * travelers
    : n(data.activitiesCost);
  const shopping = n(data.shoppingCost);

  return { flights, lodging, food, transportation, activities, shopping };
}

export function calculateTripFinances(data: TripFormData) {
  const today = new Date();
  const costs = getEffectiveCosts(data);

  const baseCost =
    costs.flights + costs.lodging + costs.food +
    costs.transportation + costs.activities + costs.shopping;

  const totalCost = baseCost * (1 + data.emergencyBuffer / 100);
  const bufferAmount = totalCost - baseCost;

  // --- Payments already made to vendors (clamped to effective cost) ---
  const flightsPaid  = Math.min(data.flightPaid          ?? 0, costs.flights);
  const lodgingPaid  = Math.min(data.lodgingPaid          ?? 0, costs.lodging);
  const foodPaid     = Math.min(data.foodPaid             ?? 0, costs.food);
  const transPaid    = Math.min(data.transportationPaid   ?? 0, costs.transportation);
  const activPaid    = Math.min(data.activitiesPaid       ?? 0, costs.activities);
  const shopPaid     = Math.min(data.shoppingPaid         ?? 0, costs.shopping);
  const totalPaid    = flightsPaid + lodgingPaid + foodPaid + transPaid + activPaid + shopPaid;

  // remainingNeeded = what still needs saving (not yet paid to vendors, not already in savings)
  const remainingNeeded = Math.max(0, totalCost - data.amountSaved - totalPaid);

  const monthsUntil = Math.max(0, differenceInMonths(data.startDate, today));
  // Use calendar days (not elapsed 24h blocks) so the runway doesn't undercount
  // by a day depending on the current time of day.
  const daysUntil   = Math.max(1, differenceInCalendarDays(data.startDate, today));

  // All savings paces are derived from the same day count so daily, weekly,
  // and monthly stay internally consistent. Using differenceInMonths here
  // truncated short runways (e.g. 54 days -> 1 month -> the whole balance due
  // "this month"), so we convert days into weeks (÷7) and average months
  // (÷30.44) instead.
  const dailySavings   = remainingNeeded / daysUntil;
  const weeklySavings  = remainingNeeded / (daysUntil / 7);
  const monthlySavings = remainingNeeded / (daysUntil / 30.44);

  if (import.meta.env?.DEV) {
    // Developer-only diagnostics for the "Stay On Track" savings math.
    console.log("[StayOnTrack] savings calc", {
      today: today.toISOString(),
      departureDate: data.startDate.toISOString(),
      daysUntilDeparture: daysUntil,
      leftToSave: remainingNeeded,
      dailySavings,
      weeklySavings,
      monthlySavings,
    });
  }

  const flexibleCosts = costs.food + costs.transportation + costs.activities + costs.shopping;
  const dailyAllowance = flexibleCosts / data.tripLength;
  const dailyAllowancePerPerson = dailyAllowance / data.travelers;

  const flightDeadline = subMonths(data.startDate, 3);
  const hotelDeadline  = subMonths(data.startDate, 2);

  const flightsFullyPaid = costs.flights > 0 && flightsPaid >= costs.flights;
  const lodgingFullyPaid = costs.lodging > 0 && lodgingPaid >= costs.lodging;

  const bookingTimeline: BookingMilestone[] = [
    {
      label: "Start tracking flights",
      description: "Begin monitoring prices and set fare alerts",
      date: subMonths(data.startDate, 6),
      type: "track",
    },
    {
      label: flightsFullyPaid ? "Flights booked" : "Book flights",
      description: flightsFullyPaid
        ? "Flights are paid — nothing left to do here."
        : "Prices are typically lowest 2–4 months out",
      date: subMonths(data.startDate, 3),
      type: "book",
      paid: flightsFullyPaid,
      paidLabel: "Flights booked ✅",
    },
    {
      label: lodgingFullyPaid ? "Lodging booked" : "Book lodging",
      description: lodgingFullyPaid
        ? "Lodging is paid — nothing left to do here."
        : "Secure your preferred hotels or rentals",
      date: subMonths(data.startDate, 2),
      type: "book",
      paid: lodgingFullyPaid,
      paidLabel: "Lodging booked ✅",
    },
    {
      label: "Finalize itinerary",
      description: "Lock in tours, restaurants, and day-by-day plans",
      date: subMonths(data.startDate, 1),
      type: "plan",
    },
    {
      label: "Final payment review",
      description: "Confirm all bookings and review your budget",
      date: subWeeks(data.startDate, 2),
      type: "review",
    },
  ];

  const income = data.monthlyIncome && data.monthlyIncome > 0 ? data.monthlyIncome : null;
  const incomePercent = income ? (monthlySavings / income) * 100 : null;

  const pressureAssessment = classifyPressure(
    remainingNeeded,
    monthlySavings,
    income,
    monthsUntil,
  );
  const realityCheck: RealityCheck = pressureAssessment.level;
  const realityIsEstimate = pressureAssessment.isEstimate;

  // --- Category progress bars ---
  const mkProg = (name: string, total: number, paid: number, color: string): CategoryProgress => ({
    name, total, paid,
    remaining: total - paid,
    pct: total > 0 ? Math.min(100, (paid / total) * 100) : 0,
    color,
  });
  const categoryProgress: CategoryProgress[] = [
    mkProg("Flights",         costs.flights,        flightsPaid, "#C16E5A"),
    mkProg("Lodging",         costs.lodging,        lodgingPaid, "#3A7A78"),
    mkProg("Food",            costs.food,           foodPaid,    "#C9943A"),
    mkProg("Transportation",  costs.transportation, transPaid,   "#8C6A8C"),
    mkProg("Activities",      costs.activities,     activPaid,   "#4A8070"),
    mkProg("Shopping & Misc", costs.shopping,       shopPaid,    "#A06050"),
  ].filter(c => c.total > 0);

  // --- Formula strings for cost breakdown card ---
  const u = (n: number) =>
    "$" + new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  const flightsFormula = data.flightPerPerson
    ? `${u(data.flightCost)}/person × ${data.travelers} traveler${data.travelers > 1 ? "s" : ""} = ${u(costs.flights)}`
    : `${u(costs.flights)} total`;
  const lodgingFormula = data.lodgingPerNight
    ? `${u(data.lodgingCost)}/night × ${data.tripLength} nights = ${u(costs.lodging)}`
    : `${u(costs.lodging)} total`;
  const foodFormula = data.foodPerDay !== false
    ? `${u(data.foodCostPerDay)}/person/day × ${data.travelers} traveler${data.travelers > 1 ? "s" : ""} × ${data.tripLength} days = ${u(costs.food)}`
    : `Total trip food budget = ${u(costs.food)}`;
  const transportationFormula = data.transportationPerPerson
    ? `${u(data.transportationCost)}/person × ${data.travelers} traveler${data.travelers > 1 ? "s" : ""} = ${u(costs.transportation)}`
    : `${u(costs.transportation)} total`;
  const activitiesFormula = data.activitiesPerPerson
    ? `${u(data.activitiesCost)}/person × ${data.travelers} traveler${data.travelers > 1 ? "s" : ""} = ${u(costs.activities)}`
    : `${u(costs.activities)} total`;
  const shoppingFormula = `${u(costs.shopping)} total`;

  const expenseCategories: ExpenseCategory[] = [
    { name: "Flights",          value: costs.flights,        color: "#BF6E4E", formula: flightsFormula        },
    { name: "Lodging",          value: costs.lodging,        color: "#2F6F6D", formula: lodgingFormula        },
    { name: "Food",             value: costs.food,           color: "#D49019", formula: foodFormula           },
    { name: "Transportation",   value: costs.transportation, color: "#7E5F8A", formula: transportationFormula },
    { name: "Activities",       value: costs.activities,     color: "#2F7A5D", formula: activitiesFormula     },
    { name: "Shopping & Misc",  value: costs.shopping,       color: "#B86A82", formula: shoppingFormula       },
  ].filter(c => c.value > 0);

  return {
    costs, baseCost, totalCost, bufferAmount,
    remainingNeeded, monthsUntil, daysUntil,
    monthlySavings, weeklySavings, dailySavings,
    dailyAllowance, dailyAllowancePerPerson,
    flightDeadline, hotelDeadline, bookingTimeline,
    realityCheck, realityIsEstimate, incomePercent,
    expenseCategories,
    totalPaid, categoryProgress,
  };
}
