import type { TripFormData } from "@/lib/schema";
import { calculateTripFinances } from "@/lib/calculations";

const fmtMoney = (val: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);

export type AffordabilityRating = {
  level: "affordable" | "stretch" | "high_risk";
  label: string;
  icon: string;
  blurb: string;
};

export function getAffordabilityRating(
  data: TripFormData,
): AffordabilityRating {
  const stats = calculateTripFinances(data);
  const incomeContext =
    stats.incomePercent !== null
      ? ` That's ${stats.incomePercent.toFixed(1)}% of your reported monthly income.`
      : "";

  if (stats.realityCheck === "funded") {
    return {
      level: "affordable",
      label: "Fully Funded",
      icon: "OK",
      blurb: `You've already saved enough for your ${data.destination} trip. Just stay on top of bookings and you're set.`,
    };
  }
  if (stats.realityCheck === "affordable") {
    return {
      level: "affordable",
      label: "Affordable",
      icon: "OK",
      blurb: `Saving ${fmtMoney(stats.monthlySavings)}/mo to fund your ${data.destination} trip looks comfortable.${incomeContext}`,
    };
  }
  if (stats.realityCheck === "stretch") {
    return {
      level: "stretch",
      label: "Stretch Budget",
      icon: "!",
      blurb: `Saving ${fmtMoney(stats.monthlySavings)}/mo is achievable but will take discipline — you may want to trim a category or push the date.${incomeContext}`,
    };
  }
  return {
    level: "high_risk",
    label: "High Pressure",
    icon: "!!",
    blurb: `Saving ${fmtMoney(stats.monthlySavings)}/mo is a significant lift for your timeline. Consider extending your trip date or cutting costs.${incomeContext}`,
  };
}

export type ReadinessLevel = "on_track" | "getting_there" | "tight" | "high_pressure";

export type ReadinessScore = {
  score: number; // 0–100
  level: ReadinessLevel;
  label: string; // "On Track" | "Getting There" | "Tight Timeline" | "High Pressure"
  blurb: string;
  bullets: string[];
  breakdown: {
    savings: number;   // out of 35
    paid: number;      // out of 10
    buffer: number;    // out of 15
    affordability: number; // out of 20
    timeline: number;  // out of 20
  };
};

export function getReadinessScore(data: TripFormData): ReadinessScore {
  const stats = calculateTripFinances(data);
  const rating = getAffordabilityRating(data);

  // --- Component scores (sum to 100) ---
  // 1. Savings progress (35) — funded percentage from saved + paid
  const fundedPct =
    stats.totalCost > 0
      ? ((data.amountSaved + stats.totalPaid) / stats.totalCost) * 100
      : 100;
  const savings = Math.round(Math.min(100, fundedPct) * 0.35 * 10) / 10;

  // 2. Already-paid (10) — vendor-locked money is high confidence
  const paidPct =
    stats.totalCost > 0 ? (stats.totalPaid / stats.totalCost) * 100 : 0;
  const paid = Math.round(Math.min(100, paidPct) * 0.10 * 10) / 10;

  // 3. Emergency buffer (15) — 10%+ is healthy, scales linearly below
  const buffer = Math.min(15, Math.max(0, (data.emergencyBuffer / 10) * 15));

  // 4. Affordability rating (20)
  const affordability =
    rating.level === "affordable" ? 20 : rating.level === "stretch" ? 12 : 4;

  // 5. Timeline pressure (20) — months runway vs what's left to save
  let timeline = 20;
  if (stats.remainingNeeded > 0) {
    if (stats.monthsUntil === 0) {
      timeline = 0;
    } else if (stats.incomePercent !== null) {
      // Lower is better: <=10% of income = full, 30%+ = 0
      const p = stats.incomePercent;
      timeline = Math.max(0, Math.min(20, 20 - ((p - 10) / 20) * 20));
    } else {
      // Fall back to raw runway
      if (stats.monthsUntil >= 12) timeline = 20;
      else if (stats.monthsUntil >= 6) timeline = 15;
      else if (stats.monthsUntil >= 3) timeline = 10;
      else if (stats.monthsUntil >= 1) timeline = 5;
      else timeline = 0;
    }
  }

  const score = Math.round(savings + paid + buffer + affordability + timeline);

  let level: ReadinessLevel;
  let label: string;
  if (score >= 80) {
    level = "on_track";
    label = "On Track";
  } else if (score >= 60) {
    level = "getting_there";
    label = "Getting There";
  } else if (score >= 40) {
    level = "tight";
    label = "Tight Timeline";
  } else {
    level = "high_pressure";
    label = "High Pressure";
  }

  // --- Personalized blurb ---
  const monthsLabel =
    stats.monthsUntil === 0
      ? "less than a month"
      : `${stats.monthsUntil} ${stats.monthsUntil === 1 ? "month" : "months"}`;
  let blurb: string;
  if (level === "on_track") {
    blurb =
      stats.remainingNeeded <= 0
        ? `Your ${data.destination} trip is fully funded with ${monthsLabel} to go — a confident, stress-free position.`
        : `You're in a strong position for ${data.destination}: savings, buffer, and runway all line up with ${monthsLabel} until departure.`;
  } else if (level === "getting_there") {
    blurb = `You're close on your ${data.destination} trip — small adjustments to buffer or pace will push you into On Track territory before departure.`;
  } else if (level === "tight") {
    blurb = `Your ${data.destination} timeline is workable but tight. Locking in bookings early and trimming one category will give you breathing room.`;
  } else {
    blurb = `Your ${data.destination} plan is under real pressure. Consider extending the date, cutting a category, or raising the savings target before booking.`;
  }

  // --- 2–3 personalized insight bullets ---
  const bullets: string[] = [];
  const sorted = [...stats.expenseCategories].sort((a, b) => b.value - a.value);
  if (sorted[0]) {
    const pct = Math.round((sorted[0].value / (stats.baseCost || 1)) * 100);
    bullets.push(
      `${sorted[0].name} is your largest expense category at ${fmtMoney(sorted[0].value)} (${pct}% of base cost).`,
    );
  }

  if (data.emergencyBuffer >= 10) {
    bullets.push(
      `Your ${data.emergencyBuffer}% emergency buffer is healthy for this trip — ${fmtMoney(stats.bufferAmount)} of padding.`,
    );
  } else if (data.emergencyBuffer > 0) {
    bullets.push(
      `Your ${data.emergencyBuffer}% emergency buffer is lean — bumping to 10% would add ${fmtMoney(Math.round(stats.baseCost * 0.1) - stats.bufferAmount)} of padding.`,
    );
  } else {
    bullets.push(
      `No emergency buffer set — a 10% cushion would add ${fmtMoney(Math.round(stats.baseCost * 0.1))} of safety.`,
    );
  }

  if (stats.remainingNeeded <= 0) {
    bullets.push(
      `You've already saved enough — your remaining work is logistics, not money.`,
    );
  } else if (stats.monthsUntil > 0) {
    bullets.push(
      `Saving ${fmtMoney(stats.monthlySavings)}/month keeps you on pace through ${monthsLabel}.`,
    );
  } else {
    bullets.push(
      `Departure is within the month — prioritize the final ${fmtMoney(stats.remainingNeeded)} on must-book items first.`,
    );
  }

  return {
    score,
    level,
    label,
    blurb,
    bullets: bullets.slice(0, 3),
    breakdown: { savings, paid, buffer, affordability, timeline },
  };
}

export function getDashboardInsights(data: TripFormData): string[] {
  const stats = calculateTripFinances(data);
  const insights: string[] = [];
  const travelerLabel =
    data.travelers === 1 ? "1 traveler" : `${data.travelers} travelers`;

  // Largest expense — destination-aware
  const sorted = [...stats.expenseCategories].sort((a, b) => b.value - a.value);
  if (sorted[0]) {
    const pct = Math.round((sorted[0].value / (stats.baseCost || 1)) * 100);
    insights.push(
      `${sorted[0].name} is your largest expense for this ${data.destination} trip at ${fmtMoney(sorted[0].value)} (${pct}% of base cost).`,
    );
  }

  // Already-paid progress
  if (stats.totalPaid > 0) {
    const paidPct = Math.round((stats.totalPaid / stats.totalCost) * 100);
    insights.push(
      `You've already paid ${fmtMoney(stats.totalPaid)} (${paidPct}%) to vendors — that's locked in and off your savings goal.`,
    );
  }

  // Buffer health
  if (data.emergencyBuffer >= 10) {
    insights.push(
      `Your ${data.emergencyBuffer}% emergency buffer adds ${fmtMoney(stats.bufferAmount)} — healthy padding for this trip.`,
    );
  } else if (data.emergencyBuffer > 0) {
    const suggested = Math.round(stats.baseCost * 0.1);
    insights.push(
      `Your ${data.emergencyBuffer}% buffer (${fmtMoney(stats.bufferAmount)}) is lean — a 10% buffer on your ${data.destination} trip would be ${fmtMoney(suggested)}.`,
    );
  } else {
    const suggested = Math.round(stats.baseCost * 0.1);
    insights.push(
      `No emergency buffer set — adding 10% to your ${data.destination} trip would be ${fmtMoney(suggested)}.`,
    );
  }

  // Funded status / pace
  if (stats.remainingNeeded <= 0) {
    insights.push(
      `You've already saved enough to cover this trip for ${travelerLabel}. You're ready to book.`,
    );
  } else if (stats.monthsUntil > 0) {
    insights.push(
      `With ${stats.monthsUntil} ${stats.monthsUntil === 1 ? "month" : "months"} until departure, setting aside ${fmtMoney(stats.monthlySavings)} each month keeps you on pace.`,
    );
  } else {
    insights.push(
      `Departure is within the month — focus the final ${fmtMoney(stats.remainingNeeded)} on top-priority bookings first.`,
    );
  }

  // Income context when available
  if (stats.incomePercent !== null && data.monthlyIncome) {
    insights.push(
      `Your monthly savings goal is ${stats.incomePercent.toFixed(1)}% of your reported ${fmtMoney(data.monthlyIncome)}/mo income.`,
    );
  }

  return insights;
}

export function getExpenseInsights(data: TripFormData): string[] {
  const stats = calculateTripFinances(data);
  const insights: string[] = [];
  const totalBase = stats.baseCost || 1;

  for (const cat of stats.expenseCategories) {
    const pct = (cat.value / totalBase) * 100;
    if (cat.name === "Food" && cat.value > 0) {
      const perDay = cat.value / data.tripLength / Math.max(1, data.travelers);
      if (perDay > 100) {
        insights.push(
          `Food spending averages ${fmtMoney(perDay)}/person/day — on the higher end.`,
        );
      } else if (perDay < 40) {
        insights.push(
          `Food spending is lean at ${fmtMoney(perDay)}/person/day.`,
        );
      } else {
        insights.push(
          `Food spending is moderate at ${fmtMoney(perDay)}/person/day.`,
        );
      }
    }
    if (cat.name === "Transportation" && pct > 15) {
      insights.push("Transportation costs are higher than average for this trip type.");
    }
    if (cat.name === "Lodging" && pct > 45) {
      insights.push(
        "Lodging takes up a large share of your budget — consider alternatives like rentals or hostels.",
      );
    }
  }

  if (insights.length === 0) {
    insights.push("Your expense mix looks balanced across categories.");
  }

  return insights;
}

export type TimelineStep = {
  date: Date | null;
  label: string;
  detail: string;
  status: "done" | "upcoming";
};

export function getTimelineSteps(data: TripFormData): TimelineStep[] {
  const stats = calculateTripFinances(data);
  const today = new Date();
  const steps: TimelineStep[] = [];

  steps.push({
    date: stats.bookingTimeline[0].date,
    label: "Start tracking flight prices",
    detail: "Set fare alerts and watch prices weekly.",
    status: stats.bookingTimeline[0].date < today ? "done" : "upcoming",
  });

  const flightsPaid =
    stats.costs.flights > 0 && data.flightPaid >= stats.costs.flights;
  steps.push({
    date: stats.flightDeadline,
    label: flightsPaid ? "Flights booked" : "Book flights",
    detail: flightsPaid
      ? `Flights are paid (${fmtMoney(data.flightPaid)}). Nothing left to do here.`
      : `Estimated flight cost: ${fmtMoney(stats.costs.flights)}. Set fare alerts and book when you see a good price.`,
    status: flightsPaid ? "done" : "upcoming",
  });

  const lodgingPaid =
    stats.costs.lodging > 0 && data.lodgingPaid >= stats.costs.lodging;
  steps.push({
    date: stats.hotelDeadline,
    label: lodgingPaid ? "Lodging booked" : "Reserve lodging",
    detail: lodgingPaid
      ? `Lodging is paid (${fmtMoney(data.lodgingPaid)}). Nothing left to do here.`
      : `Estimated lodging: ${fmtMoney(stats.costs.lodging)} across ${data.tripLength} nights. Lock in hotels, rentals, or hostels.`,
    status: lodgingPaid ? "done" : "upcoming",
  });

  // Savings checkpoints (every quarter of the remaining amount)
  if (stats.remainingNeeded > 0 && stats.monthsUntil >= 2) {
    const milestones = [0.25, 0.5, 0.75, 1];
    milestones.forEach((m) => {
      const monthsOut = Math.round(stats.monthsUntil * m);
      const checkpointDate = new Date(data.startDate);
      checkpointDate.setMonth(checkpointDate.getMonth() - (stats.monthsUntil - monthsOut));
      const target = Math.round(stats.remainingNeeded * m);
      steps.push({
        date: checkpointDate,
        label: `Save ${fmtMoney(target)} (${Math.round(m * 100)}% of goal)`,
        detail: "Stay on pace with your monthly savings target.",
        status: "upcoming",
      });
    });
  }

  const activitiesPaid =
    stats.costs.activities > 0 && data.activitiesPaid >= stats.costs.activities;
  if (stats.costs.activities > 0) {
    const oneMonthOut = new Date(data.startDate);
    oneMonthOut.setMonth(oneMonthOut.getMonth() - 1);
    steps.push({
      date: oneMonthOut,
      label: activitiesPaid ? "Activities booked" : "Purchase activity tickets",
      detail: activitiesPaid
        ? "Activities are paid."
        : "Tours and attractions sell out — book a month out.",
      status: activitiesPaid ? "done" : "upcoming",
    });
  }

  const twoWeeksOut = new Date(data.startDate);
  twoWeeksOut.setDate(twoWeeksOut.getDate() - 14);
  steps.push({
    date: twoWeeksOut,
    label: "Final payment review",
    detail: "Confirm bookings, exchange currency, and review your buffer.",
    status: "upcoming",
  });

  return steps
    .filter((s) => s.date)
    .sort((a, b) => (a.date as Date).getTime() - (b.date as Date).getTime());
}

function getSeason(date: Date): "Winter" | "Spring" | "Summer" | "Fall" {
  const m = date.getMonth();
  if (m <= 1 || m === 11) return "Winter";
  if (m <= 4) return "Spring";
  if (m <= 7) return "Summer";
  return "Fall";
}

export type ChecklistSection = {
  title: string;
  items: string[];
};

export function generatePrepChecklist(data: TripFormData): ChecklistSection[] {
  const season = getSeason(data.startDate);
  const longTrip = data.tripLength >= 10;
  const family = data.tripType === "Family";
  const solo = data.tripType === "Solo";
  const friends = data.tripType === "Friends";

  // We don't reliably know whether the destination is international without a
  // country field, so international-only items are phrased conditionally
  // ("if traveling abroad") and always included.
  const documents: string[] = [
    "Government-issued ID",
    "Passport (valid 6+ months past return) — if traveling abroad",
    "Visa or eTA — check requirements for your destination",
    "Printed copy of itinerary and confirmations",
    "Travel insurance policy",
  ];
  if (family) {
    documents.push("Birth certificates for minor children");
  }

  const packing: string[] = [
    `${season}-appropriate clothing for ${data.tripLength} days`,
    "Comfortable walking shoes",
    "Reusable water bottle",
    "Day bag / small backpack",
    "Toiletries (TSA-compliant if flying)",
    "Sunglasses and sunscreen",
  ];
  if (season === "Winter") packing.push("Warm layers, gloves, and hat");
  if (season === "Summer") packing.push("Hat and lightweight layers");
  if (longTrip) packing.push("Laundry kit or detergent sheets");

  const transportation: string[] = [
    "Confirm transportation to and from the airport",
    "Download offline maps for destination",
    "Research local transit (metro, rideshare, rental)",
    "International driving permit — if renting a car abroad",
  ];

  const financial: string[] = [
    "Notify bank of travel dates",
    "Set up a no-foreign-transaction-fee card",
    "Bring a small amount of local currency",
    "Save backup payment method separately",
  ];
  if (friends) financial.push("Agree on a cost-splitting app (Splitwise, etc.)");

  const healthSafety: string[] = [
    "Pack prescription medications in original containers",
    "Bring basic first-aid kit",
    "Save destination emergency numbers",
    "Share itinerary with someone at home",
    "Check vaccination and health advisories — if traveling abroad",
  ];
  if (solo) healthSafety.push("Plan check-in schedule with a contact at home");
  if (family) healthSafety.push("Identify nearest pediatric clinic at destination");

  const tech: string[] = [
    "Portable charger and cables",
    "Phone case and screen protector",
    "Plug adapter and voltage converter — if traveling abroad",
    "International phone plan or local SIM card — if traveling abroad",
    "Download key apps offline (maps, translator, transit)",
  ];

  const reservations: string[] = [
    "Confirm lodging check-in details",
    "Book airport transfer in advance",
  ];
  if (data.activitiesCost > 0) {
    reservations.push("Reserve major attractions and tours");
    reservations.push("Make dinner reservations for special evenings");
  }
  if (family) reservations.push("Book family-friendly tour times");
  if (friends) reservations.push("Coordinate group activities and reservations");

  return [
    { title: "Documents", items: documents },
    { title: "Packing Essentials", items: packing },
    { title: "Transportation Prep", items: transportation },
    { title: "Financial Prep", items: financial },
    { title: "Health & Safety", items: healthSafety },
    { title: "Technology", items: tech },
    { title: "Reservations", items: reservations },
  ];
}

export function getDailySpendingGuide(data: TripFormData) {
  const stats = calculateTripFinances(data);
  const perDay = (n: number) => n / data.tripLength;

  const food = perDay(stats.costs.food);
  const transport = perDay(stats.costs.transportation);
  const activities = perDay(stats.costs.activities);
  const shopping = perDay(stats.costs.shopping);
  const total = food + transport + activities + shopping;

  const tips: string[] = [];
  if (food > 0) {
    tips.push(
      `Keep food spending around ${fmtMoney(food)}/day — mix one nice meal with markets and casual lunches.`,
    );
  }
  if (transport > 0) {
    tips.push(
      `Use local transit or transit passes to stay near ${fmtMoney(transport)}/day in transportation.`,
    );
  }
  if (activities > 0) {
    tips.push(
      `Pre-book major activities online — your ${fmtMoney(activities)}/day activity budget goes further with advance pricing.`,
    );
  }
  tips.push("Track spending daily so a single splurge doesn't blow the budget.");

  return {
    perDay: { food, transport, activities, shopping, total },
    tips,
  };
}

export function getFinalSummary(data: TripFormData): string {
  const stats = calculateTripFinances(data);
  const travelerLabel =
    data.travelers === 1 ? "1 traveler" : `${data.travelers} travelers`;

  if (stats.remainingNeeded <= 0) {
    return `You're planning a ${data.tripLength}-day ${data.destination} trip for ${travelerLabel}. With ${fmtMoney(stats.totalCost)} budgeted and ${fmtMoney(data.amountSaved)} already saved, you're fully funded and ready to go. Take a final look at your checklist and start counting down.`;
  }

  if (stats.monthsUntil <= 0) {
    return `You're planning a ${data.tripLength}-day ${data.destination} trip for ${travelerLabel}. Your estimated remaining balance is ${fmtMoney(stats.remainingNeeded)}. Departure is coming up fast — review your checklist and confirm every reservation.`;
  }

  return `You're planning a ${data.tripLength}-day ${data.destination} trip for ${travelerLabel}. Your estimated remaining balance is ${fmtMoney(stats.remainingNeeded)}. Based on your timeline, saving approximately ${fmtMoney(stats.monthlySavings)}/month will keep your trip financially on track.`;
}
