import { TripFormData } from "@/lib/schema";
import { calculateTripFinances } from "@/lib/calculations";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { Download, CalendarDays, MapPin, Users, Wallet, CheckCircle, Clock, PiggyBank, Target } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  PieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip, 
  Legend 
} from "recharts";

interface DashboardProps {
  data: TripFormData;
  onUpdateData: (data: TripFormData) => void;
}

export function Dashboard({ data, onUpdateData }: DashboardProps) {
  const stats = calculateTripFinances(data);
  
  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

  const savingsProgress = Math.min(100, (data.amountSaved / stats.totalCost) * 100);

  const chartData = [
    { name: "Flights", value: data.flightCost, color: "hsl(var(--chart-1))" },
    { name: "Lodging", value: data.lodgingCost, color: "hsl(var(--chart-2))" },
    { name: "Food", value: data.foodCostPerDay * data.tripLength * data.travelers, color: "hsl(var(--chart-3))" },
    { name: "Transit", value: data.transportationCost, color: "hsl(var(--chart-4))" },
    { name: "Activities", value: data.activitiesCost, color: "hsl(var(--chart-5))" },
    { name: "Shopping", value: data.shoppingCost, color: "hsl(var(--primary))" },
  ].filter(item => item.value > 0);

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center print:hidden">
        <h2 className="text-2xl font-serif font-bold text-foreground">Your Plan</h2>
        <Button onClick={handlePrint} variant="outline" className="gap-2">
          <Download className="w-4 h-4" /> Download / Print
        </Button>
      </div>

      {/* Banner */}
      <motion.div 
        variants={item}
        className="bg-primary text-primary-foreground rounded-2xl p-6 sm:p-8 shadow-lg relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 -mt-10 -mr-10 opacity-10">
          <MapPin className="w-40 h-40" />
        </div>
        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <Badge variant="secondary" className="bg-white/20 text-white hover:bg-white/30 border-none font-medium">
              {data.budgetStyle} Style
            </Badge>
            <span className="flex items-center gap-1 text-sm bg-black/10 px-3 py-1 rounded-full">
              <CalendarDays className="w-4 h-4" /> {format(data.startDate, "MMM d, yyyy")} ({data.tripLength} days)
            </span>
            <span className="flex items-center gap-1 text-sm bg-black/10 px-3 py-1 rounded-full">
              <Users className="w-4 h-4" /> {data.travelers} Traveler{data.travelers > 1 ? "s" : ""}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-bold tracking-tight mb-2">
            {data.destination}
          </h1>
        </div>
      </motion.div>

      <motion.div variants={container} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Overview Card */}
        <motion.div variants={item} className="bg-card rounded-2xl p-6 shadow-md border border-border">
          <h3 className="text-lg font-semibold flex items-center gap-2 mb-6 text-foreground">
            <Target className="w-5 h-5 text-primary" /> Budget Overview
          </h3>
          <div className="space-y-6">
            <div className="flex justify-between items-end">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Total Estimated Cost</p>
                <p className="text-3xl font-bold font-serif text-foreground">{formatCurrency(stats.totalCost)}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-muted-foreground mb-1">Amount Saved</p>
                <p className="text-xl font-medium text-secondary">{formatCurrency(data.amountSaved)}</p>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="font-medium">{savingsProgress.toFixed(0)}% Funded</span>
                <span className="text-muted-foreground">{formatCurrency(stats.remainingNeeded)} left</span>
              </div>
              <Progress value={savingsProgress} className="h-3" />
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
              <div className="bg-muted rounded-xl p-4">
                <p className="text-xs text-muted-foreground mb-1">Daily Allowance</p>
                <p className="text-lg font-bold">{formatCurrency(stats.dailyAllowance)}<span className="text-sm font-normal text-muted-foreground">/day</span></p>
              </div>
              <div className="bg-muted rounded-xl p-4">
                <p className="text-xs text-muted-foreground mb-1">Emergency Buffer</p>
                <p className="text-lg font-bold">{formatCurrency(stats.totalCost - stats.baseCost)}</p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Savings Plan Card */}
        <motion.div variants={item} className="bg-card rounded-2xl p-6 shadow-md border border-border">
          <h3 className="text-lg font-semibold flex items-center gap-2 mb-6 text-foreground">
            <PiggyBank className="w-5 h-5 text-primary" /> Savings Plan
          </h3>
          
          {stats.remainingNeeded <= 0 ? (
            <div className="flex flex-col items-center justify-center h-[200px] text-center bg-secondary/10 rounded-xl border border-secondary/20">
              <CheckCircle className="w-12 h-12 text-secondary mb-3" />
              <h4 className="text-xl font-bold text-foreground">Fully Funded!</h4>
              <p className="text-muted-foreground">You have enough saved for this trip.</p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center gap-4 p-4 bg-primary/5 border border-primary/20 rounded-xl">
                <Clock className="w-8 h-8 text-primary shrink-0" />
                <div>
                  <p className="font-medium text-foreground">Time until trip</p>
                  <p className="text-sm text-muted-foreground">{stats.monthsUntil} months ({stats.daysUntil} days)</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="text-center p-3 border border-border rounded-xl">
                  <p className="text-xs text-muted-foreground mb-1">Monthly</p>
                  <p className="font-bold text-foreground">{formatCurrency(stats.monthlySavings)}</p>
                </div>
                <div className="text-center p-3 border border-border rounded-xl">
                  <p className="text-xs text-muted-foreground mb-1">Weekly</p>
                  <p className="font-bold text-foreground">{formatCurrency(stats.weeklySavings)}</p>
                </div>
                <div className="text-center p-3 border border-border rounded-xl">
                  <p className="text-xs text-muted-foreground mb-1">Daily</p>
                  <p className="font-bold text-foreground">{formatCurrency(stats.dailySavings)}</p>
                </div>
              </div>
            </div>
          )}
        </motion.div>

        {/* Chart Card */}
        <motion.div variants={item} className="bg-card rounded-2xl p-6 shadow-md border border-border md:col-span-2 flex flex-col md:flex-row gap-8">
          <div className="w-full md:w-1/2 min-h-[300px]">
            <h3 className="text-lg font-semibold flex items-center gap-2 mb-4 text-foreground">
              <Wallet className="w-5 h-5 text-primary" /> Cost Breakdown
            </h3>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="none"
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip 
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                />
                <Legend layout="horizontal" verticalAlign="bottom" align="center" />
              </PieChart>
            </ResponsiveContainer>
          </div>
          
          <div className="w-full md:w-1/2 flex flex-col justify-center">
            <h3 className="text-sm font-semibold text-muted-foreground mb-4 uppercase tracking-wider">Deadlines</h3>
            <div className="space-y-4">
              <div className="flex items-start gap-4 pb-4 border-b border-border">
                <div className="bg-secondary text-secondary-foreground w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0">
                  ✈️
                </div>
                <div>
                  <p className="font-semibold text-foreground">Book Flights</p>
                  <p className="text-sm text-muted-foreground">By {format(stats.flightDeadline, "MMMM d, yyyy")}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="bg-primary text-primary-foreground w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0">
                  🏨
                </div>
                <div>
                  <p className="font-semibold text-foreground">Book Hotels</p>
                  <p className="text-sm text-muted-foreground">By {format(stats.hotelDeadline, "MMMM d, yyyy")}</p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

      </motion.div>
    </div>
  );
}
