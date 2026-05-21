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
