import { z } from "zod";
import { addMonths } from "date-fns";

export const tripFormSchema = z.object({
  destination: z.string().min(1, "Destination is required"),
  startDate: z.date({
    required_error: "A start date is required.",
  }),
  tripLength: z.coerce.number().min(1, "Trip must be at least 1 day"),
  travelers: z.coerce.number().min(1, "At least 1 traveler required"),
  amountSaved: z.coerce.number().min(0),
  budgetStyle: z.enum(["Budget", "Balanced", "Luxury"]),
  
  flightCost: z.coerce.number().min(0),
  lodgingCost: z.coerce.number().min(0),
  foodCostPerDay: z.coerce.number().min(0),
  transportationCost: z.coerce.number().min(0),
  activitiesCost: z.coerce.number().min(0),
  shoppingCost: z.coerce.number().min(0),
  
  emergencyBuffer: z.coerce.number().min(0).max(30),
});

export type TripFormData = z.infer<typeof tripFormSchema>;

export const defaultTripData: TripFormData = {
  destination: "Kyoto, Japan",
  startDate: addMonths(new Date(), 6),
  tripLength: 10,
  travelers: 2,
  amountSaved: 1200,
  budgetStyle: "Balanced",
  flightCost: 1800,
  lodgingCost: 1400,
  foodCostPerDay: 80,
  transportationCost: 300,
  activitiesCost: 600,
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
];

export const defaultBookingItems: ChecklistItem[] = [
  { id: "b1", text: "Book flights", checked: false },
  { id: "b2", text: "Reserve lodging", checked: false },
  { id: "b3", text: "Purchase travel insurance", checked: false },
  { id: "b4", text: "Check visa requirements", checked: false },
  { id: "b5", text: "Arrange airport transportation", checked: false },
  { id: "b6", text: "Book major activities/tours", checked: false },
];
