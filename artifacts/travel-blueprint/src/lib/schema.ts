import { z } from "zod";
import { addMonths } from "date-fns";

export const tripFormSchema = z.object({
  destination: z.string().min(1, "Destination is required"),
  startDate: z.date({
    required_error: "A start date is required.",
  }),
  tripLength: z.coerce.number().min(1, "Trip must be at least 1 day"),
  travelers: z.coerce.number().min(1, "At least 1 traveler required"),
  tripType: z.enum(["Solo", "Couple", "Friends", "Family"]),
  amountSaved: z.coerce.number().min(0),
  monthlyIncome: z.coerce.number().min(0).optional(),
  budgetStyle: z.enum(["Budget", "Balanced", "Luxury"]),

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
  tripLength: 10,
  travelers: 2,
  tripType: "Couple",
  amountSaved: 1200,
  budgetStyle: "Balanced",
  flightCost: 900,
  flightPerPerson: true,
  lodgingCost: 140,
  lodgingPerNight: true,
  foodCostPerDay: 80,
  foodPerDay: true,
  transportationCost: 300,
  transportationPerPerson: false,
  activitiesCost: 600,
  activitiesPerPerson: false,
  shoppingCost: 400,
  emergencyBuffer: 10,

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
  { id: "bb5", text: "Research travel insurance options", checked: false },
  { id: "bb6", text: "Check vaccination requirements", checked: false },
  { id: "bb7", text: "Set a firm trip budget", checked: false },
  { id: "bb8", text: "Research best time to visit", checked: false },
];

export const defaultAfterBookingItems: ChecklistItem[] = [
  { id: "ab1", text: "Book flights", checked: false },
  { id: "ab2", text: "Book lodging", checked: false },
  { id: "ab3", text: "Purchase travel insurance", checked: false },
  { id: "ab4", text: "Reserve activities & tours", checked: false },
  { id: "ab5", text: "Confirm transportation to/from airport", checked: false },
  { id: "ab6", text: "Notify bank of travel dates", checked: false },
  { id: "ab7", text: "Check international mobile plan or get SIM card", checked: false },
  { id: "ab8", text: "Create a day-by-day itinerary", checked: false },
  { id: "ab9", text: "Review final budget", checked: false },
];

export const defaultWeekOfTravelItems: ChecklistItem[] = [
  { id: "wt1", text: "Create packing list", checked: false },
  { id: "wt2", text: "Download offline maps", checked: false },
  { id: "wt3", text: "Confirm all bookings & reservations", checked: false },
  { id: "wt4", text: "Exchange currency or top up travel card", checked: false },
  { id: "wt5", text: "Charge all devices & power banks", checked: false },
  { id: "wt6", text: "Pack bags", checked: false },
  { id: "wt7", text: "Set out-of-office notifications", checked: false },
  { id: "wt8", text: "Check weather forecast for destination", checked: false },
  { id: "wt9", text: "Arrange pet sitter / house sitter", checked: false },
  { id: "wt10", text: "Passport, ID, and travel documents in carry-on", checked: false },
];

export const defaultPackingItems = defaultWeekOfTravelItems;
export const defaultBookingItems = defaultAfterBookingItems;

export type TripType = "Solo" | "Couple" | "Friends" | "Family";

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
      { id: "ct-bb2", text: "Discuss must-haves vs. nice-to-haves for the trip", checked: false },
    ],
    afterBooking: [
      { id: "ct-ab1", text: "Reserve romantic dinners or special experiences", checked: false },
      { id: "ct-ab2", text: "Book couple-friendly activities (tours, spa, etc.)", checked: false },
      { id: "ct-ab3", text: "Confirm both partners' documents and travel insurance", checked: false },
    ],
    weekOf: [
      { id: "ct-wt1", text: "Sync travel apps and share itinerary with each other", checked: false },
      { id: "ct-wt2", text: "Plan at least one surprise activity or experience", checked: false },
    ],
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
};
