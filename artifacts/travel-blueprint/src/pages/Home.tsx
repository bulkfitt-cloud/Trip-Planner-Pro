import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TripFormData, tripFormSchema, defaultTripData } from "@/lib/schema";
import { TripForm } from "@/components/TripForm";
import { Dashboard } from "@/components/Dashboard";
import { Checklists } from "@/components/Checklists";
import { PremiumTeaser } from "@/components/PremiumTeaser";
import { AnimatePresence, motion } from "framer-motion";
import { PlaneTakeoff, Map, CheckSquare } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Home() {
  const [calculatedData, setCalculatedData] = useState<TripFormData | null>(null);

  const form = useForm<TripFormData>({
    resolver: zodResolver(tripFormSchema),
    defaultValues: defaultTripData,
  });

  function onSubmit(data: TripFormData) {
    setCalculatedData(data);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen bg-background pb-12 print:bg-white print:pb-0">
      <header className="bg-primary text-primary-foreground py-8 sm:py-12 px-4 sm:px-6 mb-6 text-center print:hidden">
        <div className="max-w-4xl mx-auto flex flex-col items-center gap-4">
          <div className="bg-white/10 p-4 rounded-full inline-block backdrop-blur-sm">
            <PlaneTakeoff className="w-8 h-8" />
          </div>
          <p className="text-primary-foreground/60 text-sm font-medium uppercase tracking-widest">Travel Blueprint</p>
          <h1 className="text-3xl md:text-5xl font-serif font-bold tracking-tight max-w-xl leading-tight">
            Stop guessing how much your dream trip will cost.
          </h1>
          <p className="text-primary-foreground/75 max-w-md text-base md:text-lg leading-relaxed">
            Travel Blueprint helps you calculate, save, and confidently plan your next trip without overspending.
          </p>
          <a
            href="#planner"
            className="mt-2 inline-flex items-center gap-2 bg-white text-primary font-semibold px-6 py-3 rounded-xl shadow-md hover:bg-white/90 active:scale-95 transition-all duration-150 text-sm md:text-base"
          >
            <PlaneTakeoff className="w-4 h-4" />
            Build My Trip Plan
          </a>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6">
        {!calculatedData ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="bg-card shadow-xl rounded-2xl p-4 sm:p-8 border border-border">
              <h2 className="text-xl sm:text-2xl font-serif font-bold mb-4 text-foreground flex items-center gap-2">
                <Map className="w-6 h-6 text-primary" />
                Plan Your Next Adventure
              </h2>
              <TripForm form={form} onSubmit={onSubmit} />
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-5"
          >
            <div className="print:hidden">
              <button 
                onClick={() => setCalculatedData(null)}
                className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 mb-4"
              >
                ← Edit trip details
              </button>
              
              <Tabs defaultValue="dashboard" className="w-full">
                <TabsList className="grid w-full grid-cols-2 max-w-md mx-auto mb-8 bg-muted/50 p-1">
                  <TabsTrigger value="dashboard" className="rounded-xl data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                    Dashboard
                  </TabsTrigger>
                  <TabsTrigger value="checklists" className="rounded-xl data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                    Checklists
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="dashboard" className="mt-0">
                  <Dashboard data={calculatedData} onUpdateData={setCalculatedData} />
                </TabsContent>
                <TabsContent value="checklists" className="mt-0">
                  <Checklists />
                </TabsContent>
              </Tabs>
            </div>
            
            <div className="hidden print:block space-y-8">
              <Dashboard data={calculatedData} onUpdateData={setCalculatedData} />
              <div className="print-page-break"></div>
              <Checklists />
            </div>
            
          </motion.div>
        )}
        {/* Premium teaser — always shown below main content */}
        <div className="mt-8 print:hidden">
          <PremiumTeaser />
        </div>
      </main>
    </div>
  );
}
