import { differenceInMonths, differenceInDays, subMonths } from "date-fns";
import { TripFormData } from "./schema";

export function calculateTripFinances(data: TripFormData) {
  const today = new Date();
  
  // Total base cost = flights + lodging + (food/day × days × travelers) + transportation + activities + shopping
  const baseCost = 
    data.flightCost + 
    data.lodgingCost + 
    (data.foodCostPerDay * data.tripLength * data.travelers) + 
    data.transportationCost + 
    data.activitiesCost + 
    data.shoppingCost;
    
  // Total trip cost = total base cost × (1 + buffer/100)
  const totalCost = baseCost * (1 + data.emergencyBuffer / 100);
  
  // Remaining needed = max(0, total trip cost − amount saved)
  const remainingNeeded = Math.max(0, totalCost - data.amountSaved);
  
  // Months until trip
  const monthsUntil = Math.max(0, differenceInMonths(data.startDate, today));
  const daysUntil = Math.max(1, differenceInDays(data.startDate, today)); // min 1 to avoid div by 0
  
  // Savings needed
  const monthlySavings = monthsUntil > 0 ? remainingNeeded / monthsUntil : remainingNeeded;
  const weeklySavings = monthlySavings * 12 / 52;
  const dailySavings = remainingNeeded / daysUntil;
  
  // Daily spending allowance = total trip cost ÷ trip length in days
  const dailyAllowance = totalCost / data.tripLength;
  
  // Deadlines
  const flightDeadline = subMonths(data.startDate, 3);
  const hotelDeadline = subMonths(data.startDate, 2);
  
  return {
    baseCost,
    totalCost,
    remainingNeeded,
    monthsUntil,
    daysUntil,
    monthlySavings,
    weeklySavings,
    dailySavings,
    dailyAllowance,
    flightDeadline,
    hotelDeadline,
  };
}
