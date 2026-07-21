import { useEffect, useMemo, useRef, useState } from "react";
import { UseFormReturn, useWatch } from "react-hook-form";
import { AnimatePresence, motion } from "framer-motion";
import {
  MapPin,
  CalendarDays,
  Users,
  User,
  Heart,
  Home,
  Briefcase,
  Wallet,
  PiggyBank,
  Plane,
  BedDouble,
  UtensilsCrossed,
  TrainFront,
  Compass,
  ShoppingBag,
  ShieldCheck,
  CreditCard,
  ClipboardCheck,
  Sparkles,
  Pencil,
  ChevronLeft,
  Calculator as CalculatorIcon,
} from "lucide-react";
import { differenceInDays, format } from "date-fns";
import { TripFormData } from "@/lib/schema";
import type { TripType } from "@/lib/schema";
import {
  BudgetStyle,
  PRESET_DESCRIPTIONS,
  resolvePresetValues,
} from "@/lib/presets";
import { getEffectiveCosts, calculateTripFinances } from "@/lib/calculations";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  CurrencyInput,
  TogglePill,
  DateRangeInput,
} from "@/components/TripForm";
import { DestinationAutocomplete } from "@/components/DestinationAutocomplete";
import { countryOnlyHint } from "@/lib/destinations";
import { cn } from "@/lib/utils";

/**
 * ONBOARDING FLOW — the calculator rendered as a mobile-first, one question
 * per screen wizard (welcome → questions → review → calculate).
 *
 * It edits the SAME react-hook-form instance the old scrolling form used, so
 * every existing behavior is preserved untouched: debounced auto-save to the
 * in-progress form draft (in Calculator), zod validation on submit, preset
 * formulas, and the submit pipeline (local draft, server draft, saved-trip
 * upsert, free-calculation gating, navigation to /plan).
 *
 * Wizard-only UI state (current step, per-category own/estimate choices, the
 * "already booked" gate) is persisted separately in localStorage so users can
 * leave and continue where they stopped.
 */

const UI_KEY = "mytravelpal:onboarding-ui:v1";

type CostCategory =
  | "flights"
  | "lodging"
  | "food"
  | "transport"
  | "activities"
  | "shopping";

type CostMode = "own" | "estimate";

type WizardUiState = {
  started: boolean;
  stepId: string;
  modes: Partial<Record<CostCategory, CostMode>>;
  booked: boolean | null;
  /**
   * Whether the user explicitly answered the split-costs question. Until they
   * do, traveler-count changes auto-default the value (2+ → split, solo → no);
   * after an explicit choice, their answer always wins.
   */
  splitChosen: boolean;
};

const DEFAULT_UI: WizardUiState = {
  started: false,
  stepId: "destination",
  modes: {},
  booked: null,
  splitChosen: false,
};

function loadUiState(): WizardUiState {
  if (typeof window === "undefined") return DEFAULT_UI;
  try {
    const raw = window.localStorage.getItem(UI_KEY);
    if (!raw) return DEFAULT_UI;
    const parsed = JSON.parse(raw) as Partial<WizardUiState>;
    return {
      started: !!parsed.started,
      stepId: typeof parsed.stepId === "string" ? parsed.stepId : "destination",
      modes: parsed.modes && typeof parsed.modes === "object" ? parsed.modes : {},
      booked: typeof parsed.booked === "boolean" ? parsed.booked : null,
      splitChosen: !!parsed.splitChosen,
    };
  } catch {
    return DEFAULT_UI;
  }
}

function saveUiState(state: WizardUiState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UI_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

/** Reset wizard progress (used by ?new=1 and after a completed calculation). */
export function clearOnboardingUiState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(UI_KEY);
  } catch {
    // ignore
  }
}

const CATEGORY_META: Record<
  CostCategory,
  {
    label: string;
    icon: typeof Plane;
    field: keyof TripFormData;
    presetField:
      | "flightCost"
      | "lodgingCost"
      | "foodCostPerDay"
      | "transportationCost"
      | "activitiesCost"
      | "shoppingCost";
    helper: string;
  }
> = {
  flights: {
    label: "Flights",
    icon: Plane,
    field: "flightCost",
    presetField: "flightCost",
    helper: "Total flight cost for all travelers.",
  },
  lodging: {
    label: "Lodging",
    icon: BedDouble,
    field: "lodgingCost",
    presetField: "lodgingCost",
    helper: "Total lodging cost for the entire stay.",
  },
  food: {
    label: "Food & Dining",
    icon: UtensilsCrossed,
    field: "foodCostPerDay",
    presetField: "foodCostPerDay",
    helper: "Food and dining costs for the trip.",
  },
  transport: {
    label: "Local Transportation",
    icon: TrainFront,
    field: "transportationCost",
    presetField: "transportationCost",
    helper: "Trains, taxis, buses, and getting around at your destination.",
  },
  activities: {
    label: "Activities & Tours",
    icon: Compass,
    field: "activitiesCost",
    presetField: "activitiesCost",
    helper: "Attractions, tours, and experiences.",
  },
  shopping: {
    label: "Shopping & Misc",
    icon: ShoppingBag,
    field: "shoppingCost",
    presetField: "shoppingCost",
    helper: "Souvenirs, gifts, and miscellaneous spending.",
  },
};

const COST_CATEGORIES: CostCategory[] = [
  "flights",
  "lodging",
  "food",
  "transport",
  "activities",
  "shopping",
];

const TRIP_TYPES: { value: TripType; label: string; icon: typeof User; blurb: string }[] = [
  { value: "Solo", label: "Solo", icon: User, blurb: "Just me" },
  { value: "Couple", label: "Couple", icon: Heart, blurb: "Me and my partner" },
  { value: "Friends", label: "Friends", icon: Users, blurb: "A group of friends" },
  { value: "Family", label: "Family", icon: Home, blurb: "Traveling with family" },
  { value: "Business", label: "Business", icon: Briefcase, blurb: "Work travel" },
];

const fmtWhole = (n: number) =>
  "$" +
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    Math.round(Number(n) || 0),
  );

/* ---------------------------------------------------------------- UI bits */

function ChoiceCard({
  selected,
  onClick,
  icon: Icon,
  title,
  subtitle,
  testId,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: typeof User;
  title: string;
  subtitle?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={cn(
        "w-full flex items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition-all duration-200",
        selected
          ? "border-primary bg-primary/8 shadow-sm"
          : "border-border bg-card hover:border-primary/40",
      )}
    >
      {Icon && (
        <span
          className={cn(
            "grid h-9 w-9 shrink-0 place-items-center rounded-lg",
            selected ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="h-4.5 w-4.5" />
        </span>
      )}
      <span className="min-w-0">
        <span
          className={cn(
            "block text-sm font-semibold",
            selected ? "text-primary" : "text-foreground",
          )}
        >
          {title}
        </span>
        {subtitle && (
          <span className="block text-xs text-muted-foreground mt-0.5">
            {subtitle}
          </span>
        )}
      </span>
    </button>
  );
}

function StepShell({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon?: typeof User;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-stretch">
      {Icon && (
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="h-7 w-7" />
        </div>
      )}
      <h2 className="text-center text-2xl font-serif font-bold text-foreground leading-snug">
        {title}
      </h2>
      {description && (
        <p className="mt-1.5 text-center text-sm text-muted-foreground max-w-sm mx-auto">
          {description}
        </p>
      )}
      <div className="mt-6 space-y-3">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ main */

interface OnboardingFlowProps {
  form: UseFormReturn<TripFormData>;
  onSubmit: (data: TripFormData) => void;
  submitLabel?: string;
  /** Edit-trip entry: skip the welcome screen and open on the review screen. */
  startAtReview?: boolean;
}

export function OnboardingFlow({
  form,
  onSubmit,
  submitLabel = "Calculate My Trip",
  startAtReview = false,
}: OnboardingFlowProps) {
  const [ui, setUi] = useState<WizardUiState>(() =>
    startAtReview
      ? { ...loadUiState(), started: true, stepId: "review", splitChosen: true }
      : loadUiState(),
  );
  const [returnToReview, setReturnToReview] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    saveUiState(ui);
  }, [ui]);

  // Watched values that drive the step list / previews.
  const travelers = Number(useWatch({ control: form.control, name: "travelers" })) || 1;
  const style = useWatch({ control: form.control, name: "budgetStyle" }) as BudgetStyle;
  const buffer = Number(useWatch({ control: form.control, name: "emergencyBuffer" })) || 0;
  const startDate = useWatch({ control: form.control, name: "startDate" }) as Date | undefined;
  const returnDate = useWatch({ control: form.control, name: "returnDate" }) as Date | undefined;
  const tripLength = Number(useWatch({ control: form.control, name: "tripLength" })) || 1;

  /**
   * The ordered list of question screens. Cost categories expand into a
   * "mode" screen plus an "amount"/"estimate" screen once a mode is chosen;
   * the buffer slider and payments screens appear only when relevant.
   */
  const steps = useMemo(() => {
    const list: string[] = [
      "destination",
      "dates",
      "travelers",
      "tripType",
      "split",
      "income",
      "saved",
      "style",
    ];
    for (const cat of COST_CATEGORIES) {
      list.push(`${cat}-mode`);
      list.push(`${cat}-value`);
    }
    list.push("buffer");
    if (buffer > 0) list.push("buffer-slider");
    list.push("booked");
    if (ui.booked) list.push("payments");
    list.push("review");
    return list;
  }, [buffer, ui.booked]);

  const stepIndex = Math.max(0, steps.indexOf(ui.stepId));
  const currentStep = steps[stepIndex] ?? "destination";
  const progressPct = ((stepIndex + 1) / steps.length) * 100;

  function goTo(stepId: string) {
    setStepError(null);
    setUi((prev) => ({ ...prev, stepId, started: true }));
    // Keep the question in view on small screens.
    requestAnimationFrame(() => {
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function validateStep(step: string): string | null {
    const v = form.getValues();
    if (step === "destination" && !String(v.destination ?? "").trim())
      return "Enter a destination to continue.";
    if (step === "dates") {
      if (!v.startDate) return "Pick a departure date to continue.";
      if (!v.returnDate) return "Pick a return date to continue.";
    }
    if (step === "travelers" && (!v.travelers || Number(v.travelers) < 1))
      return "At least 1 traveler is required.";
    return null;
  }

  function next() {
    const err = validateStep(currentStep);
    if (err) {
      setStepError(err);
      return;
    }
    // Estimate screens commit their preset value when the user continues.
    const valueMatch = currentStep.match(/^(.+)-value$/);
    if (valueMatch) {
      const cat = valueMatch[1] as CostCategory;
      if (ui.modes[cat] === "estimate") applyEstimate(cat);
    }
    if (returnToReview) {
      setReturnToReview(false);
      goTo("review");
      return;
    }
    const nextStep = steps[stepIndex + 1];
    if (nextStep) goTo(nextStep);
  }

  function back() {
    if (returnToReview) {
      setReturnToReview(false);
      goTo("review");
      return;
    }
    const prevStep = steps[stepIndex - 1];
    if (prevStep) goTo(prevStep);
  }

  function editFromReview(stepId: string) {
    setReturnToReview(true);
    goTo(stepId);
  }

  function setMode(cat: CostCategory, mode: CostMode) {
    setUi((prev) => ({ ...prev, modes: { ...prev.modes, [cat]: mode } }));
  }

  /** Current preset estimate for a category (current style/travelers/length). */
  function estimateFor(cat: CostCategory): number {
    const preset = resolvePresetValues(style, travelers, tripLength);
    return Number(preset[CATEGORY_META[cat].presetField]) || 0;
  }

  /** Write the preset estimate into the form (the same formula as before). */
  function applyEstimate(cat: CostCategory) {
    const meta = CATEGORY_META[cat];
    form.setValue(meta.field as never, estimateFor(cat) as never, {
      shouldValidate: false,
      shouldDirty: true,
    });
    if (cat === "food") {
      form.setValue("foodPerDay", true, { shouldValidate: false, shouldDirty: true });
    }
  }

  const values = form.watch();
  const effectiveCosts = getEffectiveCosts(values as TripFormData);
  const finances = calculateTripFinances(values as TripFormData);

  const paymentRows = [
    { name: "Flights", field: "flightPaid" as const, total: effectiveCosts.flights },
    { name: "Lodging", field: "lodgingPaid" as const, total: effectiveCosts.lodging },
    { name: "Food", field: "foodPaid" as const, total: effectiveCosts.food },
    { name: "Transportation", field: "transportationPaid" as const, total: effectiveCosts.transportation },
    { name: "Activities", field: "activitiesPaid" as const, total: effectiveCosts.activities },
    { name: "Shopping & Misc", field: "shoppingPaid" as const, total: effectiveCosts.shopping },
  ];
  const totalPaid = paymentRows.reduce(
    (sum, r) => sum + (Number(values[r.field]) || 0),
    0,
  );

  /* ----------------------------------------------------------- welcome */

  if (!ui.started) {
    return (
      <div className="flex flex-col items-center text-center py-6 sm:py-10">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-primary/10 text-primary mb-5">
          <Plane className="h-8 w-8" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-serif font-bold text-foreground">
          Let&rsquo;s build your trip plan
        </h2>
        <p className="mt-2 max-w-sm text-sm sm:text-base text-muted-foreground">
          We&rsquo;ll estimate your trip costs, calculate how much you need to
          save, and create your personalized travel plan.
        </p>
        <p className="mt-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground/80">
          Takes about 2 minutes
        </p>
        <Button
          type="button"
          size="lg"
          className="mt-6 h-12 w-full max-w-xs rounded-xl text-base"
          onClick={() => goTo("destination")}
          data-testid="button-start-planning"
        >
          Start Planning
        </Button>
      </div>
    );
  }

  /* ------------------------------------------------------------- steps */

  function renderCostMode(cat: CostCategory) {
    const meta = CATEGORY_META[cat];
    const mode = ui.modes[cat];
    return (
      <StepShell
        icon={meta.icon}
        title={`Do you know your ${meta.label.toLowerCase()} cost?`}
        description="You can enter it now or get an estimate based on your trip."
      >
        <ChoiceCard
          selected={mode === "own"}
          onClick={() => setMode(cat, "own")}
          icon={Pencil}
          title="Enter my own amount"
          subtitle="I know how much it will cost"
          testId={`choice-${cat}-own`}
        />
        <ChoiceCard
          selected={mode === "estimate"}
          onClick={() => setMode(cat, "estimate")}
          icon={Sparkles}
          title="Estimate it for me"
          subtitle={`Get a ${meta.label.toLowerCase()} estimate for your trip`}
          testId={`choice-${cat}-estimate`}
        />
      </StepShell>
    );
  }

  function renderCostValue(cat: CostCategory) {
    const meta = CATEGORY_META[cat];
    const mode = ui.modes[cat] ?? "own";

    if (mode === "estimate") {
      const est = estimateFor(cat);
      return (
        <StepShell
          icon={meta.icon}
          title={`Here's your estimated ${meta.label.toLowerCase()} cost`}
          description={`Based on your ${style} travel style, ${travelers} traveler${travelers > 1 ? "s" : ""}, and ${tripLength}-day trip.`}
        >
          <div className="rounded-2xl border border-primary/20 bg-primary/[0.06] p-5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Estimated {meta.label}
            </p>
            <p className="mt-1 text-3xl font-serif font-bold text-primary tabular-nums">
              {fmtWhole(cat === "food" ? est * travelers * tripLength : est)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {cat === "food"
                ? `${fmtWhole(est)} per person, per day × ${travelers} traveler${travelers > 1 ? "s" : ""} × ${tripLength} days`
                : "Estimate — prices may change. You can adjust this later."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMode(cat, "own")}
            className="mx-auto block text-xs font-semibold text-primary underline underline-offset-2"
            data-testid={`link-${cat}-own-instead`}
          >
            Use my own amount instead
          </button>
        </StepShell>
      );
    }

    return (
      <StepShell
        icon={meta.icon}
        title={`Enter your estimated ${meta.label.toLowerCase()} cost`}
        description={meta.helper}
      >
        {cat === "food" ? (
          <FormField
            control={form.control}
            name="foodCostPerDay"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <FormLabel className="mb-0">Food & Dining</FormLabel>
                  <FormField
                    control={form.control}
                    name="foodPerDay"
                    render={({ field: toggleField }) => (
                      <TogglePill
                        optionA="Total budget"
                        optionB="Per person/day"
                        value={toggleField.value as boolean}
                        onChange={toggleField.onChange}
                      />
                    )}
                  />
                </div>
                <FormControl>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                      $
                    </span>
                    <CurrencyInput field={field} className="bg-background pl-7 h-12 text-base" />
                  </div>
                </FormControl>
                <FormDescription className="text-xs">
                  {form.getValues("foodPerDay")
                    ? `Per person, per day — × ${travelers} traveler${travelers > 1 ? "s" : ""} × ${tripLength} days`
                    : "Total food budget for the entire trip"}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        ) : (
          <FormField
            control={form.control}
            name={meta.field as never}
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                      $
                    </span>
                    <CurrencyInput
                      field={field}
                      className="bg-background pl-7 h-12 text-base"
                    />
                  </div>
                </FormControl>
                <FormDescription className="text-xs">
                  Tip: round up if you&rsquo;re unsure. You can always adjust later.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </StepShell>
    );
  }

  function renderStep() {
    switch (currentStep) {
      case "destination":
        return (
          <StepShell
            icon={MapPin}
            title="Where are you going?"
            description="Let's start with your destination."
          >
            <FormField
              control={form.control}
              name="destination"
              render={({ field }) => {
                const hint = countryOnlyHint(field.value);
                return (
                  <FormItem>
                    <FormControl>
                      <DestinationAutocomplete
                        name={field.name}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        placeholder="e.g. Kyoto, Japan"
                        className="bg-background h-12 text-base"
                      />
                    </FormControl>
                    {hint ? (
                      <FormDescription className="text-amber-600">
                        {hint}
                      </FormDescription>
                    ) : null}
                    <FormMessage />
                  </FormItem>
                );
              }}
            />
          </StepShell>
        );

      case "dates":
        return (
          <StepShell
            icon={CalendarDays}
            title="When are you traveling?"
            description="Add your departure and return dates — tap the calendar or type them."
          >
            <FormField
              control={form.control}
              name="startDate"
              render={({ field }) => (
                <FormItem>
                  <DateRangeInput
                    start={field.value as Date | undefined}
                    end={returnDate}
                    onRangeChange={(from, to) => {
                      field.onChange(from);
                      form.setValue("returnDate", to, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                      if (from && to) {
                        form.setValue(
                          "tripLength",
                          Math.max(1, differenceInDays(to, from)),
                          { shouldValidate: true, shouldDirty: true },
                        );
                      }
                    }}
                  />
                  {startDate && returnDate && (
                    <p className="text-xs text-muted-foreground text-center">
                      Trip length:{" "}
                      <span className="font-semibold text-foreground">
                        {tripLength} {tripLength === 1 ? "day" : "days"}
                      </span>
                    </p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
          </StepShell>
        );

      case "travelers":
        return (
          <StepShell
            icon={Users}
            title="How many travelers are going?"
            description="Include everyone who will be part of this trip."
          >
            <div className="flex items-center justify-center gap-4">
              <Button
                type="button"
                variant="outline"
                className="h-12 w-12 rounded-xl text-xl"
                onClick={() => {
                  const cur = Number(form.getValues("travelers")) || 1;
                  const nextVal = Math.max(1, cur - 1);
                  form.setValue("travelers", nextVal, { shouldDirty: true });
                  if (!ui.splitChosen) {
                    form.setValue("splitCosts", nextVal > 1, {
                      shouldValidate: false,
                      shouldDirty: false,
                    });
                  }
                }}
                data-testid="button-travelers-minus"
              >
                −
              </Button>
              <FormField
                control={form.control}
                name="travelers"
                render={({ field }) => (
                  <FormItem className="w-24">
                    <FormControl>
                      <Input
                        type="number"
                        min="1"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          if (!ui.splitChosen) {
                            form.setValue(
                              "splitCosts",
                              Number(e.target.value) > 1,
                              { shouldValidate: false, shouldDirty: false },
                            );
                          }
                        }}
                        className="bg-background h-12 text-center text-xl font-semibold"
                        data-testid="input-travelers"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="button"
                variant="outline"
                className="h-12 w-12 rounded-xl text-xl"
                onClick={() => {
                  const cur = Number(form.getValues("travelers")) || 1;
                  const nextVal = cur + 1;
                  form.setValue("travelers", nextVal, { shouldDirty: true });
                  if (!ui.splitChosen) {
                    form.setValue("splitCosts", nextVal > 1, {
                      shouldValidate: false,
                      shouldDirty: false,
                    });
                  }
                }}
                data-testid="button-travelers-plus"
              >
                +
              </Button>
            </div>
            <p className="text-center text-xs text-muted-foreground">travelers</p>
          </StepShell>
        );

      case "tripType":
        return (
          <StepShell
            icon={Users}
            title="Who's joining you?"
            description="This personalizes your travel checklists and tips."
          >
            <FormField
              control={form.control}
              name="tripType"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  {TRIP_TYPES.map((t) => (
                    <ChoiceCard
                      key={t.value}
                      selected={field.value === t.value}
                      onClick={() => field.onChange(t.value)}
                      icon={t.icon}
                      title={t.label}
                      subtitle={t.blurb}
                      testId={`choice-triptype-${t.value.toLowerCase()}`}
                    />
                  ))}
                  <FormMessage />
                </FormItem>
              )}
            />
          </StepShell>
        );

      case "split": {
        const solo = travelers <= 1;
        return (
          <StepShell
            icon={Users}
            title="Will you be splitting costs?"
            description="This helps us show your personal share."
          >
            <FormField
              control={form.control}
              name="splitCosts"
              render={({ field }) => {
                const splitting = !solo && field.value !== false;
                return (
                  <FormItem className="space-y-3">
                    <ChoiceCard
                      selected={splitting}
                      onClick={() => {
                        if (solo) return;
                        field.onChange(true);
                        setUi((p) => ({ ...p, splitChosen: true }));
                      }}
                      icon={Users}
                      title="Yes, we'll split costs"
                      subtitle={
                        solo
                          ? "Needs more than 1 traveler"
                          : "Calculate my share of the group total"
                      }
                      testId="choice-split-yes"
                    />
                    <ChoiceCard
                      selected={!splitting}
                      onClick={() => {
                        field.onChange(false);
                        setUi((p) => ({ ...p, splitChosen: true }));
                      }}
                      icon={Wallet}
                      title="No, I'll cover everything"
                      subtitle="Show the full trip cost as mine"
                      testId="choice-split-no"
                    />
                    <FormMessage />
                  </FormItem>
                );
              }}
            />
          </StepShell>
        );
      }

      case "income":
        return (
          <StepShell
            icon={Wallet}
            title="What's your monthly income?"
            description="Optional — used to show what percentage of your income this trip requires."
          >
            <FormField
              control={form.control}
              name="monthlyIncome"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                        $
                      </span>
                      <CurrencyInput
                        field={field}
                        placeholder="Enter monthly income"
                        className="bg-background pl-7 h-12 text-base"
                      />
                    </div>
                  </FormControl>
                  <FormDescription className="text-xs text-center">
                    You can skip this — just tap Continue.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </StepShell>
        );

      case "saved":
        return (
          <StepShell
            icon={PiggyBank}
            title="How much have you saved already?"
            description="Combined total across all travelers."
          >
            <FormField
              control={form.control}
              name="amountSaved"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                        $
                      </span>
                      <CurrencyInput
                        field={field}
                        className="bg-background pl-7 h-12 text-base"
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </StepShell>
        );

      case "style":
        return (
          <StepShell
            icon={Sparkles}
            title="What's your travel style?"
            description="This helps us customize your estimates."
          >
            <FormField
              control={form.control}
              name="budgetStyle"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  {(["Budget", "Balanced", "Luxury"] as BudgetStyle[]).map((s) => (
                    <ChoiceCard
                      key={s}
                      selected={field.value === s}
                      onClick={() => field.onChange(s)}
                      icon={s === "Budget" ? PiggyBank : s === "Balanced" ? Compass : Sparkles}
                      title={s}
                      subtitle={PRESET_DESCRIPTIONS[s]}
                      testId={`choice-style-${s.toLowerCase()}`}
                    />
                  ))}
                  <FormMessage />
                </FormItem>
              )}
            />
          </StepShell>
        );

      case "buffer": {
        const enabled = buffer > 0;
        return (
          <StepShell
            icon={ShieldCheck}
            title="Would you like to add an emergency buffer?"
            description="A cushion for unexpected costs like price changes or last-minute expenses."
          >
            <ChoiceCard
              selected={enabled}
              onClick={() =>
                form.setValue("emergencyBuffer", 10, { shouldDirty: true })
              }
              icon={ShieldCheck}
              title="Yes, add a cushion"
              subtitle="We recommend 10–15%"
              testId="choice-buffer-yes"
            />
            <ChoiceCard
              selected={!enabled}
              onClick={() =>
                form.setValue("emergencyBuffer", 0, { shouldDirty: true })
              }
              icon={Wallet}
              title="No, skip buffer"
              subtitle="Keep my total as-is"
              testId="choice-buffer-no"
            />
          </StepShell>
        );
      }

      case "buffer-slider":
        return (
          <StepShell
            icon={ShieldCheck}
            title="How big should your buffer be?"
            description="We recommend 10–15% to cover unexpected costs."
          >
            <FormField
              control={form.control}
              name="emergencyBuffer"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-foreground">
                      Emergency Buffer
                    </span>
                    <span className="text-primary font-semibold tabular-nums">
                      {field.value}%
                    </span>
                  </div>
                  <FormControl>
                    <Slider
                      min={1}
                      max={30}
                      step={1}
                      value={[Number(field.value) || 1]}
                      onValueChange={(vals) => field.onChange(vals[0])}
                      className="py-4"
                    />
                  </FormControl>
                  <div className="mt-2 space-y-1.5 rounded-xl bg-muted/40 p-3.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Buffer Amount</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {fmtWhole(finances.bufferAmount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Adjusted Trip Total
                      </span>
                      <span className="font-semibold tabular-nums text-primary">
                        {fmtWhole(finances.totalCost)}
                      </span>
                    </div>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </StepShell>
        );

      case "booked":
        return (
          <StepShell
            icon={CreditCard}
            title="Have you already booked part of your trip?"
            description="If you've paid for anything, we'll subtract it from what you still need."
          >
            <ChoiceCard
              selected={ui.booked === true}
              onClick={() => setUi((p) => ({ ...p, booked: true }))}
              icon={CreditCard}
              title="I've already booked part of my trip"
              subtitle="Log what you've paid so far"
              testId="choice-booked-yes"
            />
            <ChoiceCard
              selected={ui.booked === false}
              onClick={() => setUi((p) => ({ ...p, booked: false }))}
              icon={Compass}
              title="Not yet"
              subtitle="Skip this — I haven't paid for anything"
              testId="choice-booked-no"
            />
          </StepShell>
        );

      case "payments":
        return (
          <StepShell
            icon={CreditCard}
            title="What have you paid so far?"
            description="Enter any amounts you've already put toward each category."
          >
            <div className="rounded-xl border border-border overflow-hidden">
              {paymentRows.map((row) => (
                <div
                  key={row.field}
                  className="flex items-center gap-3 px-3 py-2.5 bg-card border-b border-border/60 last:border-b-0"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground leading-none mb-0.5">
                      {row.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      of {fmtWhole(row.total)}
                    </p>
                  </div>
                  <FormField
                    control={form.control}
                    name={row.field}
                    render={({ field }) => (
                      <div className="relative w-28">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                          $
                        </span>
                        <CurrencyInput
                          field={field}
                          className="pl-5 h-9 text-sm bg-background"
                        />
                      </div>
                    )}
                  />
                </div>
              ))}
              {totalPaid > 0 && (
                <div className="px-3 py-2.5 bg-muted/30 flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">
                    Total paid so far
                  </p>
                  <p className="text-xs font-semibold text-primary tabular-nums">
                    {fmtWhole(totalPaid)}
                  </p>
                </div>
              )}
            </div>
          </StepShell>
        );

      case "review":
        return renderReview();

      default: {
        const modeMatch = currentStep.match(/^(.+)-mode$/);
        if (modeMatch) return renderCostMode(modeMatch[1] as CostCategory);
        const valueMatch = currentStep.match(/^(.+)-value$/);
        if (valueMatch) return renderCostValue(valueMatch[1] as CostCategory);
        return null;
      }
    }
  }

  /* ------------------------------------------------------------- review */

  function renderReview() {
    const v = form.getValues();
    const rows: { label: string; value: string; step: string; estimated?: boolean }[] = [
      { label: "Destination", value: v.destination || "—", step: "destination" },
      {
        label: "Dates",
        value:
          v.startDate && v.returnDate
            ? `${format(v.startDate, "MMM d, yyyy")} – ${format(v.returnDate, "MMM d, yyyy")} (${v.tripLength} days)`
            : "—",
        step: "dates",
      },
      { label: "Travelers", value: String(v.travelers), step: "travelers" },
      { label: "Trip Type", value: v.tripType, step: "tripType" },
      {
        label: "Splitting Costs",
        value:
          Number(v.travelers) > 1 && v.splitCosts !== false
            ? "Yes — split among travelers"
            : "No — my full cost",
        step: "split",
      },
      {
        label: "Monthly Income",
        value: Number(v.monthlyIncome) > 0 ? fmtWhole(Number(v.monthlyIncome)) : "Not provided",
        step: "income",
      },
      { label: "Amount Saved", value: fmtWhole(Number(v.amountSaved) || 0), step: "saved" },
      { label: "Travel Style", value: v.budgetStyle, step: "style" },
      {
        label: "Flights",
        value: fmtWhole(Number(v.flightCost) || 0),
        step: "flights-value",
        estimated: ui.modes.flights === "estimate",
      },
      {
        label: "Lodging",
        value: fmtWhole(Number(v.lodgingCost) || 0),
        step: "lodging-value",
        estimated: ui.modes.lodging === "estimate",
      },
      {
        label: "Food & Dining",
        value: v.foodPerDay
          ? `${fmtWhole(Number(v.foodCostPerDay) || 0)} per person/day`
          : fmtWhole(Number(v.foodCostPerDay) || 0),
        step: "food-value",
        estimated: ui.modes.food === "estimate",
      },
      {
        label: "Local Transportation",
        value: fmtWhole(Number(v.transportationCost) || 0),
        step: "transport-value",
        estimated: ui.modes.transport === "estimate",
      },
      {
        label: "Activities & Tours",
        value: fmtWhole(Number(v.activitiesCost) || 0),
        step: "activities-value",
        estimated: ui.modes.activities === "estimate",
      },
      {
        label: "Shopping & Misc",
        value: fmtWhole(Number(v.shoppingCost) || 0),
        step: "shopping-value",
        estimated: ui.modes.shopping === "estimate",
      },
      {
        label: "Emergency Buffer",
        value: Number(v.emergencyBuffer) > 0 ? `${v.emergencyBuffer}%` : "None",
        step: "buffer",
      },
      {
        label: "Payments Made",
        value: totalPaid > 0 ? fmtWhole(totalPaid) : "None yet",
        step: "booked",
      },
    ];

    return (
      <StepShell
        icon={ClipboardCheck}
        title="Review your trip"
        description="Check your details before we calculate everything."
      >
        <div className="rounded-xl border border-border overflow-hidden">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center gap-2 px-3.5 py-2.5 bg-card border-b border-border/60 last:border-b-0"
            >
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">{row.label}</p>
                <p className="text-sm font-medium text-foreground truncate">
                  {row.value}
                  {row.estimated && (
                    <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide text-primary/80">
                      est.
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => editFromReview(row.step)}
                className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80"
                data-testid={`button-edit-${row.step}`}
              >
                <Pencil className="h-3 w-3" />
                Edit
              </button>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-primary/20 bg-primary/[0.06] p-4 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Estimated trip total
          </p>
          <p className="mt-1 text-3xl font-serif font-bold text-primary tabular-nums">
            {fmtWhole(finances.totalCost)}
          </p>
          {Number(values.emergencyBuffer) > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Includes {values.emergencyBuffer}% emergency buffer (
              {fmtWhole(finances.bufferAmount)})
            </p>
          )}
        </div>
      </StepShell>
    );
  }

  /* ------------------------------------------------------------- render */

  const isReview = currentStep === "review";
  const modeMatch = currentStep.match(/^(.+)-mode$/);
  const modeChosen = modeMatch
    ? ui.modes[modeMatch[1] as CostCategory] !== undefined
    : true;
  const bookedChosen = currentStep !== "booked" || ui.booked !== null;
  const continueDisabled = !modeChosen || !bookedChosen;

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="mx-auto w-full max-w-md"
      >
        <div ref={topRef} className="scroll-mt-24" />

        {/* Progress */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={back}
              disabled={stepIndex === 0 && !returnToReview}
              className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
              data-testid="button-back"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
            <span className="text-xs font-medium text-muted-foreground">
              Step {stepIndex + 1} of {steps.length}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Step body */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.2 }}
          >
            {renderStep()}
          </motion.div>
        </AnimatePresence>

        {stepError && (
          <p
            className="mt-3 text-center text-sm text-destructive"
            data-testid="text-step-error"
          >
            {stepError}
          </p>
        )}

        {/* Footer buttons */}
        <div className="mt-7">
          {isReview ? (
            <Button
              type="submit"
              size="lg"
              className="h-12 w-full rounded-xl text-base"
              data-testid="button-calculate"
            >
              <CalculatorIcon className="mr-2 h-5 w-5" />
              {submitLabel}
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              onClick={next}
              disabled={continueDisabled}
              className="h-12 w-full rounded-xl text-base"
              data-testid="button-continue"
            >
              {returnToReview ? "Save & Return to Review" : "Continue"}
            </Button>
          )}
        </div>
      </form>
    </Form>
  );
}
