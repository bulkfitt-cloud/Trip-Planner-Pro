import { z } from "zod";
import { addMonths, addDays } from "date-fns";

export const tripFormSchema = z.object({
  destination: z.string().min(1, "Destination is required"),
  startDate: z.date({
    required_error: "A start date is required.",
  }),
  // Return date drives the calendar range picker. Optional for backward-compat
  // with trips saved before the range picker existed; those derive it from
  // startDate + tripLength on load (see deserializeTripData).
  returnDate: z.date().optional(),
  // tripLength stays the persisted source of truth consumed everywhere; it is
  // auto-derived from the selected date range (days between departure/return).
  tripLength: z.coerce.number().min(1, "Trip must be at least 1 day"),
  travelers: z.coerce.number().min(1, "At least 1 traveler required"),
  tripType: z.enum(["Solo", "Couple", "Friends", "Family", "Business"]),
  amountSaved: z.coerce.number().min(0),
  monthlyIncome: z.coerce.number().min(0).optional(),
  budgetStyle: z.enum(["Budget", "Balanced", "Luxury"]),

  // Whether trip costs are split among travelers. When true (and travelers > 1)
  // the app derives "your share" by dividing group totals by the traveler
  // count; when false the entered totals already represent the user's own full
  // cost, so no division happens. Defaults true for backward-compat with saved
  // multi-traveler trips, which always derived a per-person share before this
  // field existed.
  splitCosts: z.boolean().default(true),

  flightCost: z.coerce.number().min(0),
  flightPerPerson: z.boolean().default(false),

  lodgingCost: z.coerce.number().min(0),
  lodgingPerNight: z.boolean().default(false),

  foodCostPerDay: z.coerce.number().min(0),
  foodPerDay: z.boolean().default(true),

  transportationCost: z.coerce.number().min(0),
  transportationPerPerson: z.boolean().default(false),

  activitiesCost: z.coerce.number().min(0),
  activitiesPerPerson: z.boolean().default(false),

  shoppingCost: z.coerce.number().min(0),
  emergencyBuffer: z.coerce.number().min(0).max(30),

  flightPaid: z.coerce.number().min(0).default(0),
  lodgingPaid: z.coerce.number().min(0).default(0),
  foodPaid: z.coerce.number().min(0).default(0),
  transportationPaid: z.coerce.number().min(0).default(0),
  activitiesPaid: z.coerce.number().min(0).default(0),
  shoppingPaid: z.coerce.number().min(0).default(0),
});

export type TripFormData = z.infer<typeof tripFormSchema>;

export const defaultTripData: TripFormData = {
  destination: "Kyoto, Japan",
  startDate: addMonths(new Date(), 6),
  returnDate: addDays(addMonths(new Date(), 6), 10),
  tripLength: 10,
  travelers: 2,
  tripType: "Couple",
  amountSaved: 1200,
  budgetStyle: "Balanced",
  splitCosts: true,
  flightCost: 1800,
  flightPerPerson: false,
  lodgingCost: 1400,
  lodgingPerNight: false,
  foodCostPerDay: 80,
  foodPerDay: true,
  transportationCost: 300,
  transportationPerPerson: false,
  activitiesCost: 600,
  activitiesPerPerson: false,
  shoppingCost: 400,
  emergencyBuffer: 0,

  flightPaid: 0,
  lodgingPaid: 0,
  foodPaid: 0,
  transportationPaid: 0,
  activitiesPaid: 0,
  shoppingPaid: 0,
};

export type ChecklistItem = {
  id: string;
  text: string;
  checked: boolean;
};

export const defaultBeforeBookingItems: ChecklistItem[] = [
  { id: "bb1", text: "Set flight price alerts", checked: false },
  { id: "bb2", text: "Check passport expiration (6+ months validity)", checked: false },
  { id: "bb3", text: "Research visa requirements", checked: false },
  { id: "bb4", text: "Compare lodging options", checked: false },
  { id: "bb5", text: "Set a firm trip budget", checked: false },
  { id: "bb6", text: "Verify baggage fees and carry-on rules", checked: false },
];

export const defaultAfterBookingItems: ChecklistItem[] = [
  { id: "ab1", text: "Book flights", checked: false },
  { id: "ab2", text: "Book lodging", checked: false },
  { id: "ab3", text: "Purchase travel insurance", checked: false },
  { id: "ab4", text: "Download the airline app", checked: false },
  { id: "ab5", text: "Reserve airport transportation", checked: false },
  { id: "ab6", text: "Create a day-by-day itinerary", checked: false },
  { id: "ab7", text: "Share itinerary with travel companions", checked: false },
];

export const defaultWeekOfTravelItems: ChecklistItem[] = [
  { id: "wt1", text: "Confirm all bookings and reservations", checked: false },
  { id: "wt2", text: "Download offline maps", checked: false },
  { id: "wt3", text: "Save boarding passes to your phone wallet", checked: false },
  { id: "wt4", text: "Check airport terminal and gate", checked: false },
  { id: "wt5", text: "Download entertainment for the flight", checked: false },
  { id: "wt6", text: "Empty phone storage for photos and videos", checked: false },
  { id: "wt7", text: "Charge all devices and power banks", checked: false },
  { id: "wt8", text: "Pack bags", checked: false },
  { id: "wt9", text: "Keep passport and travel documents in carry-on", checked: false },
];

export const defaultPackingItems = defaultWeekOfTravelItems;
export const defaultBookingItems = defaultAfterBookingItems;

export type TripType = "Solo" | "Couple" | "Friends" | "Family" | "Business";

export interface TripTypeExtras {
  beforeBooking: ChecklistItem[];
  afterBooking: ChecklistItem[];
  weekOf: ChecklistItem[];
}

export const TRIP_TYPE_CHECKLIST_EXTRAS: Record<TripType, TripTypeExtras> = {
  Solo: {
    beforeBooking: [
      { id: "st-bb1", text: "Research solo-friendly destinations and neighbourhoods", checked: false },
      { id: "st-bb2", text: "Check solo travel safety advisories", checked: false },
      { id: "st-bb3", text: "Share full itinerary with an emergency contact at home", checked: false },
    ],
    afterBooking: [
      { id: "st-ab1", text: "Book solo-friendly lodging (private hostel room, guesthouse, etc.)", checked: false },
      { id: "st-ab2", text: "Set up a regular check-in schedule with someone at home", checked: false },
      { id: "st-ab3", text: "Research solo-safe transportation options at destination", checked: false },
    ],
    weekOf: [
      { id: "st-wt1", text: "Save local emergency numbers and nearest embassy", checked: false },
      { id: "st-wt2", text: "Note nearest hospital or urgent care at destination", checked: false },
    ],
  },
  Couple: {
    beforeBooking: [
      { id: "ct-bb1", text: "Align on a shared trip budget with your partner", checked: false },
    ],
    afterBooking: [
      { id: "ct-ab1", text: "Confirm both partners' documents and travel insurance", checked: false },
    ],
    weekOf: [],
  },
  Friends: {
    beforeBooking: [
      { id: "ft-bb1", text: "Create a group budget agreement before booking anything", checked: false },
      { id: "ft-bb2", text: "Set group rules (punctuality, spending limits, alone time)", checked: false },
      { id: "ft-bb3", text: "Vote on destination, dates, and trip style", checked: false },
    ],
    afterBooking: [
      { id: "ft-ab1", text: "Arrange shared lodging or coordinate individual rooms", checked: false },
      { id: "ft-ab2", text: "Plan group transportation (rental car, rideshares, etc.)", checked: false },
      { id: "ft-ab3", text: "Set up a cost-splitting method (Splitwise, Venmo, etc.)", checked: false },
      { id: "ft-ab4", text: "Vote on and book group activities", checked: false },
    ],
    weekOf: [
      { id: "ft-wt1", text: "Confirm everyone has valid travel documents", checked: false },
      { id: "ft-wt2", text: "Share a group contact list in case anyone gets separated", checked: false },
    ],
  },
  Family: {
    beforeBooking: [
      { id: "fam-bb1", text: "Research family-friendly and kid-safe destinations", checked: false },
      { id: "fam-bb2", text: "Check if children need their own passports or travel documents", checked: false },
      { id: "fam-bb3", text: "Factor in a larger emergency buffer for unexpected costs", checked: false },
    ],
    afterBooking: [
      { id: "fam-ab1", text: "Book family rooms or connecting accommodation", checked: false },
      { id: "fam-ab2", text: "Reserve family-friendly activities and age-appropriate tours", checked: false },
      { id: "fam-ab3", text: "Plan a slower, more flexible itinerary with downtime", checked: false },
      { id: "fam-ab4", text: "Research nearest pediatric clinic or hospital at destination", checked: false },
    ],
    weekOf: [
      { id: "fam-wt1", text: "Pack kids' essentials (snacks, entertainment, medications)", checked: false },
      { id: "fam-wt2", text: "Bring printed copies of all travel documents for every family member", checked: false },
    ],
  },
  Business: {
    beforeBooking: [
      { id: "bz-bb1", text: "Confirm company travel policy and expense limits", checked: false },
      { id: "bz-bb2", text: "Check if meetings dictate your travel dates", checked: false },
    ],
    afterBooking: [
      { id: "bz-ab1", text: "Save receipts for expense reporting", checked: false },
      { id: "bz-ab2", text: "Book lodging near your meeting locations", checked: false },
      { id: "bz-ab3", text: "Confirm Wi-Fi and workspace availability at your hotel", checked: false },
    ],
    weekOf: [
      { id: "bz-wt1", text: "Pack business attire and chargers for work devices", checked: false },
      { id: "bz-wt2", text: "Download offline copies of presentations and documents", checked: false },
    ],
  },
};

/* ---------- Smart Suggestions ---------- */

export type ChecklistSectionId = "beforeBooking" | "afterBooking" | "weekOf";

export interface SuggestionItem {
  id: string;
  text: string;
  section: ChecklistSectionId;
}

export type SuggestionGroupId =
  | "international"
  | "couple"
  | "family"
  | "luxury"
  | "beach"
  | "cold";

export interface SuggestionGroup {
  id: SuggestionGroupId;
  title: string;
  description: string;
  items: SuggestionItem[];
}

export const SUGGESTION_GROUPS: Record<SuggestionGroupId, SuggestionGroup> = {
  international: {
    id: "international",
    title: "International travel",
    description: "Cross-border essentials people most often forget.",
    items: [
      { id: "sg-int-1", text: "Notify your bank and credit cards of travel dates", section: "beforeBooking" },
      { id: "sg-int-2", text: "Check international mobile plan or buy a local eSIM", section: "afterBooking" },
      { id: "sg-int-3", text: "Save a digital and printed copy of your passport", section: "afterBooking" },
      { id: "sg-int-4", text: "Look up local tipping and etiquette norms", section: "weekOf" },
      { id: "sg-int-5", text: "Note the nearest embassy or consulate", section: "weekOf" },
      { id: "sg-int-6", text: "Have some local currency on hand for arrival", section: "weekOf" },
    ],
  },
  couple: {
    id: "couple",
    title: "Couple trip",
    description: "Make the trip feel special, not just scheduled.",
    items: [
      { id: "sg-cpl-1", text: "Plan at least one standout meal or experience", section: "afterBooking" },
      { id: "sg-cpl-2", text: "Block one unscheduled day to just wander together", section: "afterBooking" },
      { id: "sg-cpl-3", text: "Agree on one splurge you'll both enjoy", section: "beforeBooking" },
    ],
  },
  family: {
    id: "family",
    title: "Family trip",
    description: "Smoother days when traveling with kids.",
    items: [
      { id: "sg-fam-1", text: "Confirm car seat or stroller policies with airline and hotel", section: "afterBooking" },
      { id: "sg-fam-2", text: "Pack a small first-aid and medication kit", section: "weekOf" },
      { id: "sg-fam-3", text: "Build in nap or quiet time on busy days", section: "afterBooking" },
      { id: "sg-fam-4", text: "Pack snacks and refillable water bottles for travel days", section: "weekOf" },
    ],
  },
  luxury: {
    id: "luxury",
    title: "Luxury trip",
    description: "Small upgrades that make a premium trip feel premium.",
    items: [
      { id: "sg-lux-1", text: "Request early check-in or room upgrade with the hotel", section: "afterBooking" },
      { id: "sg-lux-2", text: "Pre-book signature restaurants and spa appointments", section: "afterBooking" },
      { id: "sg-lux-3", text: "Arrange private airport transfer", section: "afterBooking" },
      { id: "sg-lux-4", text: "Check lounge access for your flights", section: "weekOf" },
    ],
  },
  beach: {
    id: "beach",
    title: "Beach destination",
    description: "Sun, sand, and gear that's easy to forget.",
    items: [
      { id: "sg-bch-1", text: "Pack reef-safe sunscreen and after-sun lotion", section: "weekOf" },
      { id: "sg-bch-2", text: "Bring a quick-dry towel and waterproof phone pouch", section: "weekOf" },
      { id: "sg-bch-3", text: "Pre-book any water activities (snorkel, dive, boat day)", section: "afterBooking" },
      { id: "sg-bch-4", text: "Check sea conditions and rip current advisories", section: "weekOf" },
    ],
  },
  cold: {
    id: "cold",
    title: "Cold weather destination",
    description: "Layer smart and prepare for shorter daylight.",
    items: [
      { id: "sg-cold-1", text: "Pack base layers, insulated jacket, and waterproof boots", section: "weekOf" },
      { id: "sg-cold-2", text: "Bring hand and toe warmers for outdoor days", section: "weekOf" },
      { id: "sg-cold-3", text: "Check daylight hours and plan activities accordingly", section: "beforeBooking" },
      { id: "sg-cold-4", text: "Confirm winter tire / chain rules if renting a car", section: "afterBooking" },
    ],
  },
};

const US_STATE_OR_COUNTRY = new Set<string>([
  "usa", "us", "u.s.", "u.s.a.", "united states", "united states of america",
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado",
  "connecticut", "delaware", "florida", "georgia", "hawaii", "idaho",
  "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine",
  "maryland", "massachusetts", "michigan", "minnesota", "mississippi",
  "missouri", "montana", "nebraska", "nevada", "new hampshire", "new jersey",
  "new mexico", "new york", "north carolina", "north dakota", "ohio",
  "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina",
  "south dakota", "tennessee", "texas", "utah", "vermont", "virginia",
  "washington", "west virginia", "wisconsin", "wyoming",
  // US state abbreviations
  "al", "ak", "az", "ar", "ca", "co", "ct", "de", "fl", "ga", "hi", "id",
  "il", "in", "ia", "ks", "ky", "la", "me", "md", "ma", "mi", "mn", "ms",
  "mo", "mt", "ne", "nv", "nh", "nj", "nm", "ny", "nc", "nd", "oh", "ok",
  "or", "pa", "ri", "sc", "sd", "tn", "tx", "ut", "vt", "va", "wa", "wv",
  "wi", "wy",
]);

const BEACH_KEYWORDS = [
  "beach", "island", "coast", "bay", "hawaii", "maui", "oahu", "kauai",
  "bali", "phuket", "cancun", "tulum", "cabo", "maldives", "fiji", "tahiti",
  "bahamas", "barbados", "jamaica", "aruba", "caribbean", "santorini",
  "mykonos", "ibiza", "majorca", "mallorca", "seychelles", "mauritius",
  "punta cana", "riviera maya", "phi phi", "koh", "okinawa", "gold coast",
];

const COLD_KEYWORDS = [
  "iceland", "alaska", "norway", "finland", "sweden", "lapland", "antarctic",
  "antarctica", "arctic", "greenland", "siberia", "yukon", "patagonia",
  "switzerland", "alps", "aspen", "whistler", "banff", "jackson hole",
  "park city", "vail", "hokkaido", "niseko", "mont tremblant", "ski",
];

function destinationMatches(destination: string, keywords: string[]): boolean {
  const d = destination.toLowerCase();
  return keywords.some((k) => d.includes(k));
}

function looksInternational(destination: string): boolean {
  const trimmed = destination.trim();
  if (!trimmed) return false;
  // Require an explicit "city, region" tail. A bare city name like "Chicago"
  // gives us no signal, so we deliberately stay silent rather than flag it
  // as international and surface noisy suggestions.
  if (!trimmed.includes(",")) return false;
  const tail = trimmed.split(",").pop()!.trim();
  const normalized = tail.toLowerCase().replace(/\./g, "").trim();
  if (!normalized) return false;
  return !US_STATE_OR_COUNTRY.has(normalized);
}

export function detectSuggestionGroups(input: {
  destination: string;
  tripType: TripType;
  budgetStyle: "Budget" | "Balanced" | "Luxury";
  startDate: Date;
}): SuggestionGroupId[] {
  const groups: SuggestionGroupId[] = [];
  if (looksInternational(input.destination)) groups.push("international");
  if (input.tripType === "Couple") groups.push("couple");
  if (input.tripType === "Family") groups.push("family");
  if (input.budgetStyle === "Luxury") groups.push("luxury");
  if (destinationMatches(input.destination, BEACH_KEYWORDS)) groups.push("beach");
  if (destinationMatches(input.destination, COLD_KEYWORDS)) groups.push("cold");
  return groups;
}
