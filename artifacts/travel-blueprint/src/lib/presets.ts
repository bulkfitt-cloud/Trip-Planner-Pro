import { TripFormData } from "./schema";

export type BudgetStyle = "Budget" | "Balanced" | "Luxury";

type CostPreset = Pick<
  TripFormData,
  | "flightCost"
  | "flightPerPerson"
  | "lodgingCost"
  | "lodgingPerNight"
  | "foodCostPerDay"
  | "foodPerDay"
  | "transportationCost"
  | "transportationPerPerson"
  | "activitiesCost"
  | "activitiesPerPerson"
  | "shoppingCost"
  | "emergencyBuffer"
>;

export const BUDGET_PRESETS: Record<BudgetStyle, CostPreset> = {
  Budget: {
    flightCost: 420,
    flightPerPerson: true,
    lodgingCost: 55,
    lodgingPerNight: true,
    foodCostPerDay: 25,
    foodPerDay: true,
    transportationCost: 120,
    transportationPerPerson: false,
    activitiesCost: 150,
    activitiesPerPerson: false,
    shoppingCost: 100,
    emergencyBuffer: 5,
  },
  Balanced: {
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
  },
  Luxury: {
    flightCost: 2400,
    flightPerPerson: true,
    lodgingCost: 380,
    lodgingPerNight: true,
    foodCostPerDay: 160,
    foodPerDay: true,
    transportationCost: 600,
    transportationPerPerson: false,
    activitiesCost: 1600,
    activitiesPerPerson: false,
    shoppingCost: 1200,
    emergencyBuffer: 15,
  },
};

export const PRESET_DESCRIPTIONS: Record<BudgetStyle, string> = {
  Budget:
    "Hostels or budget hotels, street food and local eateries, public transit, free or low-cost activities.",
  Balanced:
    "Mid-range hotels, mix of dining out and local spots, occasional taxis, popular attractions and tours.",
  Luxury:
    "Boutique hotels or resorts, fine dining, private transfers, premium experiences and excursions.",
};
