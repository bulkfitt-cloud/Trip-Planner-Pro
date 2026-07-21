import { format } from "date-fns";
import type { TripFormData } from "@/lib/schema";
import { calculateTripFinances } from "@/lib/calculations";

const fmtMoney = (val: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);

export type AffordabilityRating = {
  level: "affordable" | "manageable" | "stretch" | "high_risk";
  label: string;
  icon: string;
  blurb: string;
  /** True when no income was provided and the rating is an estimate. */
  isEstimate: boolean;
};

export function getAffordabilityRating(
  data: TripFormData,
): AffordabilityRating {
  const stats = calculateTripFinances(data);
  const isEstimate = stats.realityIsEstimate && stats.realityCheck !== "funded";
  const incomeContext =
    stats.incomePercent !== null
      ? ` That's ${stats.incomePercent.toFixed(1)}% of your reported monthly income.`
      : "";
  const estimateNote = isEstimate
    ? " This is an estimate — add your monthly income for a rating based on your actual budget."
    : "";

  if (stats.realityCheck === "funded") {
    return {
      level: "affordable",
      label: "Fully Funded",
      icon: "OK",
      blurb: `You've already saved enough for your ${data.destination} trip. Just stay on top of bookings and you're set.`,
      isEstimate: false,
    };
  }
  if (stats.realityCheck === "affordable") {
    return {
      level: "affordable",
      label: "Affordable",
      icon: "OK",
      blurb: `Saving ${fmtMoney(stats.monthlySavings)}/mo to fund your ${data.destination} trip looks comfortable.${incomeContext}${estimateNote}`,
      isEstimate,
    };
  }
  if (stats.realityCheck === "manageable") {
    return {
      level: "manageable",
      label: "Manageable",
      icon: "OK",
      blurb: `Saving ${fmtMoney(stats.monthlySavings)}/mo for your ${data.destination} trip is a realistic pace with steady planning.${incomeContext}${estimateNote}`,
      isEstimate,
    };
  }
  if (stats.realityCheck === "stretch") {
    return {
      level: "stretch",
      label: "Stretch Budget",
      icon: "!",
      blurb: `Saving ${fmtMoney(stats.monthlySavings)}/mo is achievable but will take discipline — trimming one category or adding a little time would ease the pace.${incomeContext}${estimateNote}`,
      isEstimate,
    };
  }
  return {
    level: "high_risk",
    label: "High Pressure",
    icon: "!!",
    blurb: `Saving ${fmtMoney(stats.monthlySavings)}/mo is a significant lift for your timeline. Extending your departure or trimming costs would bring this into reach.${incomeContext}${estimateNote}`,
    isEstimate,
  };
}

export type ReadinessLevel =
  | "on_track"
  | "good_progress"
  | "needs_attention"
  | "early_planning"
  | "getting_started";

export type ReadinessScore = {
  score: number; // 0–100
  level: ReadinessLevel;
  label: string; // "On Track" | "Good Progress" | "Needs Attention" | "Early Planning" | "Just Getting Started"
  blurb: string;
  bullets: string[];
  breakdown: {
    savings: number;       // out of 35
    paid: number;          // out of 10
    affordability: number; // out of 35
    timeline: number;      // out of 20
    bufferBonus: number;   // bonus, out of 5 (never a penalty)
  };
};

/** Readiness label for a given 0–100 score — shared thresholds everywhere. */
function readinessLevelForScore(score: number): { level: ReadinessLevel; label: string } {
  if (score >= 80) return { level: "on_track", label: "On Track" };
  if (score >= 60) return { level: "good_progress", label: "Good Progress" };
  if (score >= 40) return { level: "needs_attention", label: "Needs Attention" };
  if (score >= 20) return { level: "early_planning", label: "Early Planning" };
  return { level: "getting_started", label: "Just Getting Started" };
}

export function getReadinessScore(data: TripFormData): ReadinessScore {
  const stats = calculateTripFinances(data);
  const rating = getAffordabilityRating(data);

  // --- Component scores (base sums to 100; buffer is a bonus on top) ---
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

  // 3. Affordability rating (35)
  const affordability =
    rating.level === "affordable"
      ? 35
      : rating.level === "manageable"
        ? 26
        : rating.level === "stretch"
          ? 16
          : 6;

  // 4. Timeline (20) — purely how much planning runway remains. Fully funded
  //    trips get full credit regardless of date.
  let timeline: number;
  if (stats.remainingNeeded <= 0) {
    timeline = 20;
  } else if (stats.monthsUntil >= 12) {
    timeline = 20;
  } else if (stats.monthsUntil >= 9) {
    timeline = 18;
  } else if (stats.monthsUntil >= 6) {
    timeline = 15;
  } else if (stats.monthsUntil >= 3) {
    timeline = 10;
  } else if (stats.monthsUntil >= 1) {
    timeline = 5;
  } else {
    timeline = 0;
  }

  // 5. Emergency-buffer BONUS (0–5) — never a penalty. No buffer costs
  //    nothing; adding one earns up to 5 extra points.
  const b = data.emergencyBuffer;
  let bufferBonus: number;
  if (b >= 10) bufferBonus = 5;
  else if (b >= 5) bufferBonus = Math.round((2 + ((b - 5) / 5) * 2) * 10) / 10; // up to 4
  else if (b > 0) bufferBonus = Math.round(((b / 5) * 2) * 10) / 10;            // up to 2
  else bufferBonus = 0;

  const score = Math.min(
    100,
    Math.round(savings + paid + affordability + timeline + bufferBonus),
  );

  const { level, label } = readinessLevelForScore(score);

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
        : `You're in a strong position for ${data.destination}: savings, affordability, and runway all line up with ${monthsLabel} until departure.`;
  } else if (level === "good_progress") {
    blurb = `You're making good progress on your ${data.destination} trip — keeping your savings pace will carry you into On Track territory before departure.`;
  } else if (level === "needs_attention") {
    blurb = `Your ${data.destination} plan is moving — a focused push on savings this month will lift your score quickly.`;
  } else if (level === "early_planning") {
    blurb = `You're in the early planning stage for ${data.destination}. The plan below shows exactly what to do next — every dollar saved moves your score up.`;
  } else {
    blurb = `You're just getting started on your ${data.destination} trip — that's the right time to plan. Follow the steps below and watch your score climb.`;
  }

  // --- 2–4 specific, number-driven next actions ---
  const bullets: string[] = [];

  if (stats.remainingNeeded <= 0) {
    bullets.push(
      "You've already saved enough — your remaining work is logistics, not money.",
    );
  } else {
    // Next readiness milestone (in dollars of additional savings).
    const milestones = [20, 40, 60, 80];
    const next = milestones.find((m) => m > score);
    if (next && stats.totalCost > 0) {
      // Each saved dollar adds (35 / totalCost) base points.
      const pointsNeeded = next - score;
      const dollarsNeeded = Math.ceil((pointsNeeded / 35) * stats.totalCost);
      if (dollarsNeeded > 0 && dollarsNeeded < stats.remainingNeeded) {
        bullets.push(
          `Save ${fmtMoney(dollarsNeeded)} more to reach your next readiness milestone (${next} points).`,
        );
      }
    }
    if (stats.monthsUntil > 0) {
      bullets.push(
        `Saving ${fmtMoney(stats.monthlySavings)} per month keeps you on pace for your ${format(data.startDate, "MMM d, yyyy")} departure.`,
      );
    } else {
      bullets.push(
        `Departure is within the month — prioritize the final ${fmtMoney(stats.remainingNeeded)} on must-book items first.`,
      );
    }

    // Only suggest extending when it meaningfully lowers the monthly target.
    const extendMonths = 3;
    const newMonthly =
      stats.remainingNeeded / (stats.daysUntil / 30.44 + extendMonths);
    if (
      stats.monthlySavings - newMonthly >= 75 &&
      newMonthly <= stats.monthlySavings * 0.75
    ) {
      bullets.push(
        `Extending your departure by ${extendMonths} months would lower your target to approximately ${fmtMoney(newMonthly)} per month.`,
      );
    }
  }

  const sorted = [...stats.expenseCategories].sort((a, b) => b.value - a.value);
  if (sorted[0]) {
    const pct = Math.round((sorted[0].value / (stats.baseCost || 1)) * 100);
    bullets.push(
      `${sorted[0].name} is your largest expense at ${pct}% of your trip budget (${fmtMoney(sorted[0].value)}).`,
    );
  }

  if (data.emergencyBuffer <= 0) {
    bullets.push(
      `Adding a 5% emergency buffer would give you an extra cushion of ${fmtMoney(Math.round(stats.baseCost * 0.05))} — and bonus readiness points.`,
    );
  } else if (data.emergencyBuffer >= 10) {
    bullets.push(
      `Your ${data.emergencyBuffer}% emergency buffer is healthy — ${fmtMoney(stats.bufferAmount)} of padding (full 5-point bonus).`,
    );
  }

  return {
    score,
    level,
    label,
    blurb,
    bullets: bullets.slice(0, 4),
    breakdown: { savings, paid, affordability, timeline, bufferBonus },
  };
}

export type TravelStyleProfile = {
  style: "Budget" | "Balanced" | "Luxury";
  tagline: string;       // short status line (e.g. "Frugal & Flexible")
  blurb: string;         // 1–2 sentence personalized summary
  saveOn: { label: string; note: string };
  splurgeOn: { label: string; note: string };
  behavior: string;      // AI-assistant-style spending recommendation
};

export function getTravelStyleProfile(data: TripFormData): TravelStyleProfile {
  const stats = calculateTripFinances(data);
  const sorted = [...stats.expenseCategories].sort((a, b) => b.value - a.value);
  const top = sorted[0]?.name ?? "your largest category";
  const flexible = sorted.filter((c) =>
    ["Food", "Transportation", "Activities", "Shopping & Misc"].includes(c.name),
  );
  const topFlexible = flexible[0]?.name ?? "Activities";
  const travelerLabel =
    data.travelers === 1 ? "as a solo traveler" : `for ${data.travelers} travelers`;

  if (data.budgetStyle === "Budget") {
    return {
      style: "Budget",
      tagline: "Frugal & Flexible",
      blurb: `You're prioritizing affordability for your ${data.destination} trip — flexible lodging, local food, and low-cost activities ${travelerLabel}.`,
      saveOn: {
        label: "Lodging",
        note: "Hostels, guesthouses, or shared rentals can cut your single largest variable. Mid-week stays and outskirts neighborhoods stretch each dollar further.",
      },
      splurgeOn: {
        label: "One signature experience",
        note: `Set aside a modest splurge in ${topFlexible.toLowerCase()} for a single unforgettable moment — the story you'll retell long after the receipts are gone.`,
      },
      behavior:
        "Track daily spending in a simple notes app, lean on street food and public transit, and pre-book free or low-cost activities to keep the trip light and spontaneous.",
    };
  }

  if (data.budgetStyle === "Luxury") {
    return {
      style: "Luxury",
      tagline: "Curated & Comfortable",
      blurb: `You're prioritizing premium stays, convenience, and curated experiences in ${data.destination} ${travelerLabel} — quality over quantity is the operating principle.`,
      saveOn: {
        label: "Shopping & Misc",
        note: "Trim discretionary shopping and impulse extras — the experience is the souvenir. Bundling tours and pre-paid transfers also keeps surprise fees off the bill.",
      },
      splurgeOn: {
        label: top,
        note: `Your highest spend (${top.toLowerCase()}) is exactly where the upgrades pay off — private guides, premium seating, and signature dining will define the trip.`,
      },
      behavior:
        "Pre-book everything that matters, use a premium travel card for protections and points, and reserve a daily concierge buffer for spontaneous upgrades.",
    };
  }

  // Balanced (default)
  return {
    style: "Balanced",
    tagline: "Comfort with Intent",
    blurb: `You're balancing comfort with smart spending on your ${data.destination} trip ${travelerLabel} — leaving room for memorable experiences without overextending.`,
    saveOn: {
      label: topFlexible,
      note: `${topFlexible} is your largest flexible category — mixing a few self-catered meals or transit passes here frees budget for the moments that count.`,
    },
    splurgeOn: {
      label: "Activities",
      note: "Pick one or two standout experiences — a guided tour, a signature dinner, or a day trip — and protect that budget line from compromise.",
    },
    behavior:
      "Review spending every few days, mix premium and local options, and keep a small reserve for the unplanned discovery that makes a trip memorable.",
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

// --- Destination-aware add-ons ---
//
// Inspects the free-text destination and returns extra checklist items grouped
// by section. Multiple region tags can match (e.g. "Bali, Indonesia" matches
// both tropical and southeast_asia). Items are deduped at merge time.
type RegionAddon = {
  documents?: string[];
  packing?: string[];
  transportation?: string[];
  financial?: string[];
  healthSafety?: string[];
  tech?: string[];
  reservations?: string[];
  cultural?: string[]; // becomes a new "Local Culture & Etiquette" section
};

const REGION_RULES: Array<{
  match: RegExp;
  label: string;
  addon: RegionAddon;
}> = [
  {
    label: "Japan",
    match: /\b(japan|tokyo|kyoto|osaka|hokkaido|okinawa|kyushu|nara|hiroshima|fukuoka|sapporo|nagoya|takayama)\b/i,
    addon: {
      tech: [
        "Set up eSIM or rent a pocket WiFi for reliable data",
        "Download offline translation tools (Google Translate Japanese pack, DeepL)",
      ],
      financial: [
        "Bring some local cash — many shops and shrines are cash-only",
        "Load an IC transit card (Suica / Pasmo / ICOCA) on Apple/Google Wallet",
      ],
      reservations: [
        "Reserve Shinkansen seats and JR Pass before arrival if eligible",
      ],
      cultural: [
        "Review temple and shrine etiquette (bow, cleanse hands, no flash photos)",
        "Carry a small bag for trash — public bins are rare",
        "Learn basic phrases: arigatou, sumimasen, eki",
        "Tipping is not customary — exceptional service is the norm",
      ],
    },
  },
  {
    label: "South Korea",
    match: /\b(korea|seoul|busan|jeju|incheon|gyeongju)\b/i,
    addon: {
      tech: [
        "Set up eSIM or rent a pocket WiFi at Incheon",
        "Install Naver Maps / KakaoMap — Google Maps is limited",
      ],
      financial: [
        "Load a T-money transit card for subway and buses",
      ],
      cultural: [
        "Use two hands when giving or receiving items",
        "Remove shoes before entering homes and traditional restaurants",
      ],
    },
  },
  {
    label: "China",
    match: /\b(china|beijing|shanghai|chengdu|xi'?an|guangzhou|shenzhen|hong\s*kong)\b/i,
    addon: {
      tech: [
        "Set up a reliable VPN before arrival (most Western apps are blocked)",
        "Install WeChat and Alipay — they replace most payment and messaging apps",
      ],
      documents: [
        "Confirm China visa requirements well in advance",
      ],
      cultural: [
        "Carry your passport — it's required to buy train tickets and check in",
      ],
    },
  },
  {
    label: "Europe",
    match: /\b(europe|france|paris|nice|lyon|italy|rome|venice|florence|milan|naples|spain|barcelona|madrid|seville|valencia|germany|berlin|munich|hamburg|frankfurt|netherlands|amsterdam|rotterdam|belgium|brussels|austria|vienna|salzburg|switzerland|zurich|geneva|prague|czech|portugal|lisbon|porto|greece|athens|santorini|hungary|budapest|poland|warsaw|krakow|ireland|dublin|scotland|edinburgh|london|england|uk|united\s*kingdom|britain|wales|cardiff|croatia|zagreb|dubrovnik|slovenia|ljubljana|estonia|latvia|lithuania|malta|monaco|luxembourg|bratislava|bucharest|sofia|tallinn|riga|vilnius|brugge|bruges|sevilla)\b/i,
    addon: {
      documents: [
        "Verify Schengen / ETIAS / UK ETA requirements for your nationality",
      ],
      transportation: [
        "Compare rail pass options (Eurail, Interrail, country-specific passes)",
        "Pre-book high-speed trains (TGV, AVE, Frecciarossa) for better fares",
      ],
      financial: [
        "Notify your bank about international purchases",
        "Carry a small euro/local cash stash for cafes and markets",
        "Learn local tipping expectations (rounding up is often enough)",
      ],
      tech: [
        "Confirm Type C/F (or G in UK) plug adapters",
      ],
      cultural: [
        "Many shops close midday on Sundays — plan grocery runs ahead",
      ],
    },
  },
  {
    label: "Italy",
    match: /\b(italy|rome|venice|florence|milan|naples|sicily|amalfi|tuscany|cinque\s*terre)\b/i,
    addon: {
      cultural: [
        "Validate regional train tickets at the platform machine before boarding",
        "Many restaurants add a coperto (cover charge) — tipping is optional",
      ],
    },
  },
  {
    label: "UK & Ireland",
    match: /\b(london|england|britain|uk|united\s*kingdom|scotland|edinburgh|wales|cardiff|ireland|dublin|belfast)\b/i,
    addon: {
      tech: [
        "UK uses Type G plugs — pack the right adapter",
      ],
      transportation: [
        "Tap a contactless card on the London Underground (no separate Oyster card needed)",
      ],
    },
  },
  {
    label: "Tropical / Beach",
    match: /\b(hawaii|maui|oahu|kauai|honolulu|bali|denpasar|ubud|thailand|phuket|krabi|koh\s*samui|koh\s*tao|maldives|fiji|tahiti|bora\s*bora|caribbean|jamaica|bahamas|barbados|st\.?\s*lucia|aruba|cancun|cozumel|tulum|playa\s*del\s*carmen|riviera\s*maya|costa\s*rica|tamarindo|nosara|seychelles|mauritius|zanzibar|punta\s*cana|dominican|puerto\s*rico|cuba|cayman|turks|grenada|antigua|saint\s*martin|sint\s*maarten|belize|roatan)\b/i,
    addon: {
      packing: [
        "Reef-safe sunscreen (zinc-based, oxybenzone-free)",
        "Quick-dry swim and beach attire",
        "Light rain jacket — tropical showers are common",
      ],
      healthSafety: [
        "Mosquito protection (DEET or picaridin) and after-bite care",
        "Aloe vera or after-sun lotion",
      ],
      cultural: [
        "Plan around humidity — schedule heavier activities for the morning",
      ],
    },
  },
  {
    label: "Southeast Asia",
    match: /\b(thailand|bangkok|chiang\s*mai|vietnam|hanoi|ho\s*chi\s*minh|saigon|cambodia|siem\s*reap|angkor|laos|luang\s*prabang|indonesia|bali|jakarta|yogyakarta|philippines|manila|cebu|palawan|malaysia|kuala\s*lumpur|penang|singapore)\b/i,
    addon: {
      financial: [
        "Bring crisp USD for visa-on-arrival and small exchanges",
      ],
      healthSafety: [
        "Check vaccination guidance (Hep A, typhoid, Japanese encephalitis where relevant)",
        "Pack oral rehydration salts and basic stomach meds",
      ],
      cultural: [
        "Dress modestly when visiting temples — cover shoulders and knees",
      ],
    },
  },
  {
    label: "Mexico & Central America",
    match: /\b(mexico|mexico\s*city|cdmx|cancun|tulum|playa\s*del\s*carmen|oaxaca|guadalajara|merida|cozumel|riviera\s*maya|guatemala|belize|honduras|nicaragua|costa\s*rica|panama)\b/i,
    addon: {
      healthSafety: [
        "Stick to bottled or filtered water; avoid raw produce washed in tap water",
      ],
      financial: [
        "Carry small peso bills for taxis, tips, and markets",
      ],
    },
  },
  {
    label: "Middle East",
    match: /\b(dubai|uae|united\s*arab\s*emirates|abu\s*dhabi|qatar|doha|israel|tel\s*aviv|jerusalem|jordan|amman|petra|egypt|cairo|luxor|oman|muscat|saudi|riyadh|jeddah|bahrain|kuwait)\b/i,
    addon: {
      packing: [
        "Modest clothing covering shoulders and knees for religious sites",
      ],
      cultural: [
        "Respect Friday prayer hours — many businesses close",
        "Public displays of affection are discouraged in most areas",
      ],
    },
  },
  {
    label: "Africa & Safari",
    match: /\b(kenya|nairobi|maasai|tanzania|serengeti|kilimanjaro|zanzibar|south\s*africa|cape\s*town|johannesburg|kruger|botswana|namibia|zimbabwe|victoria\s*falls|morocco|marrakech|casablanca|fez|chefchaouen|rwanda|uganda|ethiopia|safari|madagascar)\b/i,
    addon: {
      packing: [
        "Neutral-color clothing for game drives (avoid bright colors and white)",
        "Wide-brim hat, binoculars, and a headlamp",
      ],
      healthSafety: [
        "Anti-malarial medication where required — consult a travel clinic",
        "Yellow fever vaccination certificate if entry requires it",
      ],
    },
  },
  {
    label: "South America",
    match: /\b(peru|cusco|cuzco|machu\s*picchu|lima|sacred\s*valley|bolivia|la\s*paz|uyuni|brazil|rio|sao\s*paulo|argentina|buenos\s*aires|patagonia|chile|santiago|atacama|colombia|bogota|medellin|cartagena|ecuador|quito|galapagos|uruguay|montevideo)\b/i,
    addon: {
      healthSafety: [
        "Yellow fever vaccination for Amazon basin regions",
      ],
      cultural: [
        "Carry small bills — change for large notes is often scarce",
      ],
    },
  },
  {
    label: "High Altitude",
    match: /\b(cusco|cuzco|machu\s*picchu|sacred\s*valley|la\s*paz|uyuni|lhasa|tibet|nepal|kathmandu|annapurna|everest|leh|ladakh|quito|bogota|aspen|denver|santa\s*fe)\b/i,
    addon: {
      healthSafety: [
        "Plan 1–2 acclimatization days before high-altitude hiking",
        "Consider acetazolamide (Diamox) after consulting your doctor",
      ],
      packing: [
        "Sun protection is critical at altitude — SPF 50+ and lip balm",
      ],
    },
  },
  {
    label: "Australia & New Zealand",
    match: /\b(australia|sydney|melbourne|brisbane|perth|cairns|gold\s*coast|tasmania|uluru|great\s*barrier|new\s*zealand|auckland|wellington|christchurch|queenstown)\b/i,
    addon: {
      documents: [
        "Apply for ETA / NZeTA online before departure",
      ],
      packing: [
        "Reef-safe sunscreen and a wide-brim hat — UV is intense year-round",
      ],
      tech: [
        "Australia/NZ use Type I plugs — pack the right adapter",
      ],
    },
  },
  {
    label: "Iceland & Nordic",
    match: /\b(iceland|reykjavik|greenland|faroe|svalbard|tromso|norway|bergen|lofoten|finland|helsinki|rovaniemi|lapland|sweden|stockholm|kiruna)\b/i,
    addon: {
      packing: [
        "Waterproof shell and insulated layers — weather changes in minutes",
        "Sturdy waterproof hiking boots",
      ],
      transportation: [
        "Check daylight hours — plan driving around limited winter light",
      ],
    },
  },
];

function getDestinationAddons(data: TripFormData, season: string): {
  perSection: Required<Omit<RegionAddon, "cultural">>;
  cultural: string[];
  matchedLabels: string[];
} {
  const dest = data.destination ?? "";
  const matched = REGION_RULES.filter((r) => r.match.test(dest));

  const merge = (key: keyof Omit<RegionAddon, "cultural">) => {
    const all = matched.flatMap((r) => r.addon[key] ?? []);
    return Array.from(new Set(all));
  };

  const cultural = Array.from(
    new Set(matched.flatMap((r) => r.addon.cultural ?? [])),
  );

  // Climate-aware add-ons that work alongside region matches
  const isTropical = matched.some((r) =>
    /Tropical|Southeast Asia/.test(r.label),
  );
  const packingExtras: string[] = [];
  if (isTropical && (season === "Summer" || season === "Spring")) {
    packingExtras.push("Lightweight, breathable fabrics for high humidity");
  }

  return {
    perSection: {
      documents: merge("documents"),
      packing: [...merge("packing"), ...packingExtras],
      transportation: merge("transportation"),
      financial: merge("financial"),
      healthSafety: merge("healthSafety"),
      tech: merge("tech"),
      reservations: merge("reservations"),
    },
    cultural,
    matchedLabels: matched.map((r) => r.label),
  };
}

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

  // --- Destination-aware additions ---
  const addons = getDestinationAddons(data, season);
  const append = (base: string[], extra: string[]) => {
    const seen = new Set(base.map((s) => s.toLowerCase()));
    for (const item of extra) {
      if (!seen.has(item.toLowerCase())) {
        base.push(item);
        seen.add(item.toLowerCase());
      }
    }
  };
  append(documents, addons.perSection.documents);
  append(packing, addons.perSection.packing);
  append(transportation, addons.perSection.transportation);
  append(financial, addons.perSection.financial);
  append(healthSafety, addons.perSection.healthSafety);
  append(tech, addons.perSection.tech);
  append(reservations, addons.perSection.reservations);

  const sections: ChecklistSection[] = [
    { title: "Documents", items: documents },
    { title: "Packing Essentials", items: packing },
    { title: "Transportation Prep", items: transportation },
    { title: "Financial Prep", items: financial },
    { title: "Health & Safety", items: healthSafety },
    { title: "Technology", items: tech },
    { title: "Reservations", items: reservations },
  ];

  // Append a new section only when destination-specific cultural items exist
  if (addons.cultural.length > 0) {
    const title =
      addons.matchedLabels.length === 1
        ? `Local Culture & Etiquette · ${addons.matchedLabels[0]}`
        : "Local Culture & Etiquette";
    sections.push({ title, items: addons.cultural });
  }

  return sections;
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
    data.travelers === 1
      ? "solo"
      : data.travelers === 2
        ? "for two"
        : `for your group of ${data.travelers}`;
  const monthsLabel =
    stats.monthsUntil === 0
      ? "the final stretch"
      : stats.monthsUntil === 1
        ? "the month ahead"
        : `the next ${stats.monthsUntil} months`;

  if (stats.remainingNeeded <= 0) {
    return `You're not guessing your way into this trip anymore — you have a clear financial roadmap built around your real numbers. Your ${data.tripLength}-day ${data.destination} adventure ${travelerLabel} is fully funded at ${fmtMoney(stats.totalCost)}, and every category is accounted for. The hardest part — the saving, the math, the wondering if it would even work — is behind you. What's left is the easy part: showing up.`;
  }

  if (stats.monthsUntil <= 0) {
    return `You're not guessing your way into this trip anymore — you have a clear financial roadmap built around your real numbers. With departure to ${data.destination} just days away, the focus shifts from planning to execution: confirm every reservation, walk through your checklist, and trust the work you've already done. The runway is short, but the plan is solid.`;
  }

  return `You're not guessing your way into this trip anymore — you have a clear financial roadmap built around your real numbers. Your ${data.tripLength}-day ${data.destination} adventure ${travelerLabel} is shaped by your actual income, expenses, and timeline — not someone else's idea of what it should cost. Save ${fmtMoney(stats.monthlySavings)} a month across ${monthsLabel}, and you'll arrive at departure day with the trip funded, the checklist done, and the confidence that you built this yourself.`;
}
