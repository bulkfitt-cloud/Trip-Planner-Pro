import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChecklistItem,
  TripType,
  TRIP_TYPE_CHECKLIST_EXTRAS,
  defaultBeforeBookingItems,
  defaultAfterBookingItems,
  defaultWeekOfTravelItems,
} from "@/lib/schema";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, CheckCircle2, Circle, Search, CalendarCheck, Luggage } from "lucide-react";
import { cn } from "@/lib/utils";

interface SectionProps {
  number: number;
  title: string;
  subtitle: string;
  icon: React.ElementType;
  items: ChecklistItem[];
  setItems: (items: ChecklistItem[]) => void;
}

function ChecklistSection({ number, title, subtitle, icon: Icon, items, setItems }: SectionProps) {
  const [newText, setNewText] = useState("");

  const completed = items.filter((i) => i.checked).length;
  const total = items.length;
  const progress = total === 0 ? 0 : (completed / total) * 100;
  const allDone = total > 0 && completed === total;

  const toggle = (id: string) =>
    setItems(items.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)));

  const remove = (id: string) =>
    setItems(items.filter((item) => item.id !== id));

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    setItems([
      ...items,
      { id: Math.random().toString(36).substring(7), text: newText.trim(), checked: false },
    ]);
    setNewText("");
  };

  return (
    <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
      {/* Section header */}
      <div className="px-5 pt-5 pb-4 border-b border-border">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Icon className="w-4.5 h-4.5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-primary uppercase tracking-wide">
                  Step {number}
                </span>
              </div>
              <h3 className="text-base font-semibold text-foreground leading-tight">{title}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
            </div>
          </div>
          {/* Progress pill */}
          <div
            className={cn(
              "shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full",
              allDone
                ? "bg-emerald-100 text-emerald-700"
                : "bg-muted text-muted-foreground"
            )}
          >
            {completed}/{total}
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-4 h-1.5 bg-muted rounded-full overflow-hidden">
          <motion.div
            className={cn("h-full rounded-full", allDone ? "bg-emerald-500" : "bg-primary")}
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          />
        </div>
        {allDone && (
          <p className="text-xs text-emerald-600 font-medium mt-1.5">All done!</p>
        )}
      </div>

      {/* Items */}
      <div className="px-4 py-3 space-y-1.5 print:hidden">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, height: 0, marginTop: 0 }}
              animate={{ opacity: 1, height: "auto", marginTop: 6 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.18 }}
            >
              <div
                className={cn(
                  "group flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-all",
                  item.checked
                    ? "bg-muted/30 border-transparent"
                    : "bg-background border-border hover:border-primary/30"
                )}
              >
                <button
                  className="shrink-0 focus:outline-none"
                  onClick={() => toggle(item.id)}
                  aria-label={item.checked ? "Mark as incomplete" : "Mark as complete"}
                >
                  {item.checked ? (
                    <CheckCircle2 className="w-5 h-5 text-primary" />
                  ) : (
                    <Circle className="w-5 h-5 text-muted-foreground" />
                  )}
                </button>
                <span
                  className={cn(
                    "flex-1 text-sm transition-all duration-200 cursor-pointer select-none",
                    item.checked
                      ? "line-through text-muted-foreground"
                      : "text-foreground font-medium"
                  )}
                  onClick={() => toggle(item.id)}
                >
                  {item.text}
                </span>
                <button
                  className="shrink-0 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity focus:opacity-100 focus:outline-none"
                  onClick={() => remove(item.id)}
                  aria-label="Remove item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Print view */}
      <div className="hidden print:block px-4 py-3 space-y-1.5">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-2 py-1">
            <div
              className="w-4 h-4 border border-black rounded-sm shrink-0 flex items-center justify-center"
              style={{ backgroundColor: item.checked ? "#e5e7eb" : "white" }}
            >
              {item.checked && <span className="text-xs leading-none">✓</span>}
            </div>
            <span className={item.checked ? "line-through text-gray-500 text-sm" : "text-sm"}>
              {item.text}
            </span>
          </div>
        ))}
      </div>

      {/* Add item */}
      <form
        onSubmit={add}
        className="flex gap-2 px-4 pb-4 pt-2 print:hidden"
      >
        <Input
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Add a custom item..."
          className="flex-1 bg-background h-9 text-sm"
        />
        <Button type="submit" variant="secondary" size="sm" className="gap-1.5 shrink-0">
          <Plus className="w-3.5 h-3.5" /> Add
        </Button>
      </form>
    </div>
  );
}

export function Checklists({ tripType }: { tripType?: TripType }) {
  const extras = tripType ? TRIP_TYPE_CHECKLIST_EXTRAS[tripType] : null;
  const [beforeBooking, setBeforeBooking] = useState<ChecklistItem[]>([
    ...defaultBeforeBookingItems,
    ...(extras?.beforeBooking ?? []),
  ]);
  const [afterBooking, setAfterBooking] = useState<ChecklistItem[]>([
    ...defaultAfterBookingItems,
    ...(extras?.afterBooking ?? []),
  ]);
  const [weekOf, setWeekOf] = useState<ChecklistItem[]>([
    ...defaultWeekOfTravelItems,
    ...(extras?.weekOf ?? []),
  ]);

  const allItems = [...beforeBooking, ...afterBooking, ...weekOf];
  const totalDone = allItems.filter((i) => i.checked).length;
  const totalAll = allItems.length;
  const overallPct = totalAll === 0 ? 0 : Math.round((totalDone / totalAll) * 100);

  return (
    <div className="space-y-5">
      {/* Overall progress header */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Trip Checklists</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {totalDone} of {totalAll} tasks complete
            </p>
          </div>
          <span className="text-2xl font-bold text-primary tabular-nums">{overallPct}%</span>
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <motion.div
            className={cn(
              "h-full rounded-full",
              overallPct === 100 ? "bg-emerald-500" : "bg-primary"
            )}
            initial={{ width: 0 }}
            animate={{ width: `${overallPct}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          />
        </div>
      </div>

      {/* Three sections */}
      <ChecklistSection
        number={1}
        title="Before Booking"
        subtitle="Research and prepare before you commit"
        icon={Search}
        items={beforeBooking}
        setItems={setBeforeBooking}
      />
      <ChecklistSection
        number={2}
        title="After Booking"
        subtitle="Lock in the essentials once flights are confirmed"
        icon={CalendarCheck}
        items={afterBooking}
        setItems={setAfterBooking}
      />
      <ChecklistSection
        number={3}
        title="Week of Travel"
        subtitle="Final prep so nothing slips through the cracks"
        icon={Luggage}
        items={weekOf}
        setItems={setWeekOf}
      />
    </div>
  );
}
