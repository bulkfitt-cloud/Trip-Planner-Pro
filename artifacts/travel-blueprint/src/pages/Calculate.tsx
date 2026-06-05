import { Calculator } from "@/components/Calculator";

/**
 * /calculate — the trip calculator as its own route. Premium users reach it
 * from the dashboard's "Calculate New Trip" quick action (their Home is the
 * dashboard, not the calculator). Free / signed-out users land on the
 * calculator at "/" instead.
 */
export default function Calculate() {
  return <Calculator />;
}
