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

  transportationCost: z.coerce.number().min(0),
  transportationPerPerson: z.boolean().default(false),

  activitiesCost: z.coerce.number().min(0),
  activitiesPerPerson: z.boolean().default(false),

  shoppingCost: z.coerce.number().min(0),
  emergencyBuffer: z.coerce.number().min(0).max(30),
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
  transportationCost: 300,
  transportationPerPerson: false,
  activitiesCost: 600,
  activitiesPerPerson: false,
  shoppingCost: 400,
  emergencyBuffer: 10,
};

export type ChecklistItem = {
  id: string;
  text: string;
  checked: boolean;
};

export const defaultPackingItems: ChecklistItem[] = [
  { id: "p1", text: "Passport / ID", checked: false },
  { id: "p2", text: "Comfortable walking shoes", checked: false },
  { id: "p3", text: "Weather-appropriate clothing", checked: false },
  { id: "p4", text: "Toiletries & medications", checked: false },
  { id: "p5", text: "Universal power adapter", checked: false },
  { id: "p6", text: "Phone & chargers", checked: false },
  { id: "p7", text: "Copies of important documents", checked: false },
  { id: "p8", text: "Reusable water bottle", checked: false },
  { id: "p9", text: "Travel-size first aid kit", checked: false },
  { id: "p10", text: "Snacks for travel days", checked: false },
];

export const defaultBookingItems: ChecklistItem[] = [
  { id: "b1", text: "Book flights", checked: false },
  { id: "b2", text: "Reserve lodging", checked: false },
  { id: "b3", text: "Purchase travel insurance", checked: false },
  { id: "b4", text: "Check visa requirements", checked: false },
  { id: "b5", text: "Arrange airport transportation", checked: false },
  { id: "b6", text: "Book major activities/tours", checked: false },
  { id: "b7", text: "Notify bank of travel dates", checked: false },
  { id: "b8", text: "Exchange currency or set up travel card", checked: false },
];
