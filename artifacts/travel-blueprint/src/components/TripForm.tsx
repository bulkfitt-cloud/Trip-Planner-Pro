import { useEffect, useRef, useState, type ComponentProps } from "react";
import { UseFormReturn, useWatch } from "react-hook-form";
import { TripFormData } from "@/lib/schema";
import { BUDGET_PRESETS, PRESET_DESCRIPTIONS, BudgetStyle, resolvePresetValues } from "@/lib/presets";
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
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Calculator, Sparkles, X, User, Heart, Users, Home, ChevronDown, CreditCard, ShieldCheck } from "lucide-react";
import { format, differenceInDays, parse, isValid, startOfDay } from "date-fns";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { getEffectiveCosts, calculateTripFinances } from "@/lib/calculations";
import { useEntitlements } from "@/hooks/useEntitlements";
import { DestinationAutocomplete } from "@/components/DestinationAutocomplete";
import { countryOnlyHint } from "@/lib/destinations";

interface TripFormProps {
  form: UseFormReturn<TripFormData>;
  onSubmit: (data: TripFormData) => void;
  submitLabel?: string;
}

type CostPresetKey =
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
  | "emergencyBuffer";

const PRESET_FIELDS: CostPresetKey[] = [
  "flightCost",
  "flightPerPerson",
  "lodgingCost",
  "lodgingPerNight",
  "foodCostPerDay",
  "foodPerDay",
  "transportationCost",
  "transportationPerPerson",
  "activitiesCost",
  "activitiesPerPerson",
  "shoppingCost",
];

/**
 * Currency text input that accepts numbers with up to 2 decimal places.
 * Blocks letters, symbols, and extra decimal points while typing, and uses a
 * numeric keypad on mobile via inputMode="decimal". The raw string is stored on
 * the form; the zod schema coerces it to a number on submit.
 */
const CURRENCY_RE = /^\d*\.?\d{0,2}$/;

type CurrencyFieldLike = {
  value: unknown;
  onChange: (value: string) => void;
  onBlur: () => void;
  name: string;
  ref: ComponentProps<typeof Input>["ref"];
};

function CurrencyInput({
  field,
  onAfterChange,
  ...rest
}: {
  field: CurrencyFieldLike;
  onAfterChange?: () => void;
} & Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "onBlur" | "name" | "ref" | "type"
>) {
  const display =
    field.value === undefined || field.value === null ? "" : String(field.value);
  return (
    <Input
      {...rest}
      type="text"
      inputMode="decimal"
      name={field.name}
      ref={field.ref}
      value={display}
      onBlur={field.onBlur}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === "" || CURRENCY_RE.test(raw)) {
          field.onChange(raw);
          onAfterChange?.();
        }
      }}
    />
  );
}

function TogglePill({
  optionA,
  optionB,
  value,
  onChange,
}: {
  optionA: string;
  optionB: string;
  value: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="inline-flex rounded-lg border border-border overflow-hidden text-xs font-medium shrink-0">
      <button
        type="button"
        onClick={() => onChange(false)}
        className={cn(
          "px-2.5 py-1.5 transition-colors",
          !value
            ? "bg-primary text-primary-foreground"
            : "bg-background text-muted-foreground hover:bg-muted"
        )}
      >
        {optionA}
      </button>
      <button
        type="button"
        onClick={() => onChange(true)}
        className={cn(
          "px-2.5 py-1.5 transition-colors border-l border-border",
          value
            ? "bg-primary text-primary-foreground"
            : "bg-background text-muted-foreground hover:bg-muted"
        )}
      >
        {optionB}
      </button>
    </div>
  );
}

interface CostFieldProps {
  form: UseFormReturn<TripFormData>;
  name: CostPresetKey;
  label: string;
  helperText: string;
  toggleName?: CostPresetKey;
  toggleOptionA?: string;
  toggleOptionB?: string;
  onUserEdit: (field: CostPresetKey) => void;
}

function CostField({
  form,
  name,
  label,
  helperText,
  toggleName,
  toggleOptionA,
  toggleOptionB,
  onUserEdit,
}: CostFieldProps) {
  const toggleValue = toggleName
    ? (useWatch({ control: form.control, name: toggleName }) as boolean)
    : false;

  return (
    <FormField
      control={form.control}
      name={name as never}
      render={({ field }) => (
        <FormItem>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <FormLabel className="mb-0">{label}</FormLabel>
            {toggleName && toggleOptionA && toggleOptionB && (
              <FormField
                control={form.control}
                name={toggleName as never}
                render={({ field: toggleField }) => (
                  <TogglePill
                    optionA={toggleOptionA}
                    optionB={toggleOptionB}
                    value={toggleField.value as boolean}
                    onChange={(v) => {
                      toggleField.onChange(v);
                      onUserEdit(toggleName);
                    }}
                  />
                )}
              />
            )}
          </div>
          <FormControl>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                $
              </span>
              <CurrencyInput
                field={field}
                className="bg-background pl-7"
                onAfterChange={() => onUserEdit(name)}
              />
            </div>
          </FormControl>
          <FormDescription className="text-xs mt-1">
            {toggleName
              ? toggleValue
                ? toggleOptionB === "Per night"
                  ? `Per night — multiplied by ${form.getValues("tripLength")} nights`
                  : toggleOptionB === "Per person/day"
                  ? `Per person, per day — × ${form.getValues("travelers")} traveler${form.getValues("travelers") > 1 ? "s" : ""} × ${form.getValues("tripLength")} days`
                  : `Per person — multiplied by ${form.getValues("travelers")} travelers`
                : toggleOptionB === "Per person/day"
                ? "Total food budget for the entire trip"
                : "Total for all travelers / entire stay"
              : helperText}
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function TripForm({
  form,
  onSubmit,
  submitLabel = "Calculate My Trip",
}: TripFormProps) {
  // Fields the user has manually edited since the last preset apply
  const [userEditedFields, setUserEditedFields] = useState<Set<CostPresetKey>>(
    new Set()
  );

  // Banner state: shown when style changes and some fields were skipped
  const [banner, setBanner] = useState<{
    style: BudgetStyle;
    skippedCount: number;
  } | null>(null);
  const [showPayments, setShowPayments] = useState(false);
  const { entitlements } = useEntitlements();
  const isPremium = entitlements.isPremium;

  // Track the last style we applied presets for
  const prevStyleRef = useRef<BudgetStyle>(form.getValues("budgetStyle"));

  // Whether the user has explicitly chosen a split-costs answer. Until they do,
  // we auto-derive the default from the traveler count (>1 → Yes, =1 → No) as
  // they edit the Travelers field. We intentionally hook the Travelers input's
  // onChange rather than a watch effect, so loading/editing a saved trip
  // (form.reset) never clobbers its stored splitCosts value.
  const userPickedSplitRef = useRef(false);

  // Reactive traveler count used only to display the split-costs radio. Solo
  // trips can never split, so the radio always reads "No" when travelers <= 1
  // regardless of the stored value (which is inert for solo). This is read-only
  // — it never writes splitCosts, so it can't clobber hydrated/edited trips.
  const watchedTravelersForSplit = useWatch({
    control: form.control,
    name: "travelers",
  });

  const watchedStyle = useWatch({
    control: form.control,
    name: "budgetStyle",
  }) as BudgetStyle;

  function markUserEdited(field: CostPresetKey) {
    setUserEditedFields((prev) => new Set(prev).add(field));
  }

  function applyPresets(style: BudgetStyle, overrideAll: boolean) {
    // Flights/lodging presets are per-unit; resolve them to totals using the
    // current traveler count and trip length so every category (except food)
    // reads as a flat total in the form.
    const preset = resolvePresetValues(
      style,
      form.getValues("travelers"),
      form.getValues("tripLength"),
    );
    let skipped = 0;

    for (const field of PRESET_FIELDS) {
      if (overrideAll || !userEditedFields.has(field)) {
        form.setValue(field as never, preset[field as keyof typeof preset] as never, {
          shouldValidate: false,
          shouldDirty: false,
        });
      } else {
        skipped++;
      }
    }

    if (overrideAll) {
      setUserEditedFields(new Set());
    }

    setBanner(overrideAll || skipped === 0 ? null : { style, skippedCount: skipped });
  }

  // Auto-apply when travel style changes (respects user edits)
  useEffect(() => {
    if (watchedStyle !== prevStyleRef.current) {
      prevStyleRef.current = watchedStyle;
      applyPresets(watchedStyle, false);
    }
  }, [watchedStyle]);

  const currentStyle = watchedStyle;

  // Reactive effective costs for payment rows
  const allFormValues = form.watch();
  const effectiveCosts = getEffectiveCosts(allFormValues as TripFormData);
  // Live finances (base cost, buffer amount, adjusted total) for the emergency
  // buffer preview. Reuses the single source of truth so the form preview and
  // the dashboard never diverge.
  const finances = calculateTripFinances(allFormValues as TripFormData);
  const fmtAmt = (n: number) =>
    "$" + new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  const fmtWhole = (n: number) =>
    "$" + new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(n));

  const paymentRows = [
    { name: "Flights",         field: "flightPaid"         as const, total: effectiveCosts.flights,        color: "#C16E5A" },
    { name: "Lodging",         field: "lodgingPaid"         as const, total: effectiveCosts.lodging,        color: "#3A7A78" },
    { name: "Food",            field: "foodPaid"            as const, total: effectiveCosts.food,           color: "#C9943A" },
    { name: "Transportation",  field: "transportationPaid"  as const, total: effectiveCosts.transportation, color: "#8C6A8C" },
    { name: "Activities",      field: "activitiesPaid"      as const, total: effectiveCosts.activities,     color: "#4A8070" },
    { name: "Shopping & Misc", field: "shoppingPaid"        as const, total: effectiveCosts.shopping,       color: "#A06050" },
  ];

  const totalPaidInForm = paymentRows.reduce(
    (sum, r) => sum + (Number(allFormValues[r.field]) || 0), 0
  );
  const totalEstimated = paymentRows.reduce((sum, r) => sum + r.total, 0);
  const overallPaymentPct = totalEstimated > 0 ? Math.min(100, (totalPaidInForm / totalEstimated) * 100) : 0;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

        {/* Basic Info */}
        <div className="space-y-3">
          <h3 className="text-base font-serif font-semibold text-primary border-b border-border pb-2">
            The Basics
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="destination"
              render={({ field }) => {
                const hint = countryOnlyHint(field.value);
                return (
                  <FormItem>
                    <FormLabel>Destination</FormLabel>
                    <FormControl>
                      <DestinationAutocomplete
                        name={field.name}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        placeholder="e.g. Kyoto, Japan"
                        className="bg-background"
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

            <FormField
              control={form.control}
              name="startDate"
              render={({ field }) => {
                const start = field.value as Date | undefined;
                const end = form.watch("returnDate") as Date | undefined;
                const length = form.watch("tripLength");
                return (
                  <FormItem className="flex flex-col justify-end">
                    <FormLabel>Departure / Return Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full pl-3 text-left font-normal bg-background",
                              !start && "text-muted-foreground"
                            )}
                          >
                            {start && end ? (
                              `${format(start, "MMM d")} — ${format(end, "MMM d, yyyy")}`
                            ) : start ? (
                              `${format(start, "MMM d, yyyy")} — …`
                            ) : (
                              <span>Select travel dates</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <TypedDateRangeInputs
                          start={start}
                          end={end}
                          onRangeChange={(from, to) => {
                            field.onChange(from);
                            form.setValue("returnDate", to, {
                              shouldValidate: true,
                              shouldDirty: true,
                            });
                            if (from && to) {
                              const len = Math.max(
                                1,
                                differenceInDays(to, from)
                              );
                              form.setValue("tripLength", len, {
                                shouldValidate: true,
                                shouldDirty: true,
                              });
                            }
                          }}
                        />
                        <Calendar
                          mode="range"
                          selected={{ from: start, to: end }}
                          onSelect={(range) => {
                            field.onChange(range?.from);
                            form.setValue("returnDate", range?.to, {
                              shouldValidate: true,
                              shouldDirty: true,
                            });
                            if (range?.from && range?.to) {
                              const len = Math.max(
                                1,
                                differenceInDays(range.to, range.from)
                              );
                              form.setValue("tripLength", len, {
                                shouldValidate: true,
                                shouldDirty: true,
                              });
                            }
                          }}
                          numberOfMonths={2}
                          disabled={(date) =>
                            date < new Date(new Date().setHours(0, 0, 0, 0))
                          }
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    {start && end && (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Trip length:{" "}
                        <span className="font-medium text-foreground">
                          {length} {length === 1 ? "day" : "days"}
                        </span>
                      </p>
                    )}
                    <FormMessage />
                  </FormItem>
                );
              }}
            />

            <FormField
              control={form.control}
              name="travelers"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Travelers</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input
                        type="number"
                        min="1"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          if (!userPickedSplitRef.current) {
                            form.setValue(
                              "splitCosts",
                              Number(e.target.value) > 1,
                              { shouldValidate: false, shouldDirty: false },
                            );
                          }
                        }}
                        className="bg-background pr-20"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        people
                      </span>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="splitCosts"
            render={({ field }) => {
              const splitting =
                Number(watchedTravelersForSplit) > 1 && field.value !== false;
              return (
                <FormItem className="rounded-xl border border-primary/15 bg-primary/[0.06] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2.5">
                      <Users className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <div>
                        <FormLabel className="mb-0 block text-sm font-semibold text-foreground">
                          Are you splitting trip costs with multiple people?
                        </FormLabel>
                        <FormDescription className="mt-0.5 text-xs">
                          This helps us show your personal share.
                        </FormDescription>
                      </div>
                    </div>
                    <FormControl>
                      <RadioGroup
                        value={splitting ? "yes" : "no"}
                        onValueChange={(v) => {
                          userPickedSplitRef.current = true;
                          field.onChange(v === "yes");
                        }}
                        className="flex flex-col gap-2 sm:w-[230px]"
                      >
                        {(
                          [
                            { value: "yes", label: "Yes, split costs among travelers" },
                            { value: "no", label: "No, show my full cost" },
                          ] as const
                        ).map((opt) => (
                          <FormItem key={opt.value} className="space-y-0">
                            <FormControl>
                              <RadioGroupItem
                                value={opt.value}
                                className="sr-only"
                              />
                            </FormControl>
                            <FormLabel
                              className={cn(
                                "block cursor-pointer rounded-lg border-2 px-3 py-2 text-xs transition-all duration-200",
                                (opt.value === "yes") === splitting
                                  ? "border-primary bg-card font-semibold text-primary"
                                  : "border-border bg-card/60 text-muted-foreground hover:border-primary/40",
                              )}
                            >
                              {opt.label}
                            </FormLabel>
                          </FormItem>
                        ))}
                      </RadioGroup>
                    </FormControl>
                  </div>
                  <FormMessage />
                </FormItem>
              );
            }}
          />
        </div>

        {/* Savings & Style */}
        <div className="space-y-3">
          <h3 className="text-base font-serif font-semibold text-primary border-b border-border pb-2">
            Savings & Style
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="amountSaved"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount Already Saved</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                        $
                      </span>
                      <CurrencyInput
                        field={field}
                        className="bg-background pl-7"
                      />
                    </div>
                  </FormControl>
                  <FormDescription className="text-xs">
                    Combined total across all travelers
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="monthlyIncome"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Monthly Income{" "}
                    <span className="text-muted-foreground font-normal text-xs">(optional)</span>
                  </FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                      <CurrencyInput
                        field={field}
                        placeholder="e.g. 5000"
                        className="bg-background pl-7"
                      />
                    </div>
                  </FormControl>
                  <FormDescription className="text-xs">
                    Used to calculate what percentage of your income this trip requires
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="budgetStyle"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Travel Style</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="flex gap-2"
                    >
                      {(["Budget", "Balanced", "Luxury"] as BudgetStyle[]).map(
                        (style) => (
                          <FormItem key={style} className="flex-1 space-y-0">
                            <FormControl>
                              <RadioGroupItem value={style} className="sr-only" />
                            </FormControl>
                            <FormLabel
                              className={cn(
                                "cursor-pointer block text-center py-2 px-2 rounded-lg border-2 text-sm transition-all duration-200",
                                field.value === style
                                  ? "border-primary bg-primary/8 text-primary font-semibold"
                                  : "border-border hover:border-primary/40 text-muted-foreground"
                              )}
                            >
                              {style}
                            </FormLabel>
                          </FormItem>
                        )
                      )}
                    </RadioGroup>
                  </FormControl>
                  <FormDescription className="text-xs mt-1.5">
                    {PRESET_DESCRIPTIONS[currentStyle]}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* Estimated Costs */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h3 className="text-base font-serif font-semibold text-primary">
              Estimated Costs
            </h3>
            <button
              type="button"
              onClick={() => applyPresets(currentStyle, true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 bg-primary/8 hover:bg-primary/12 px-3 py-1.5 rounded-lg transition-colors"
              data-testid="button-apply-preset"
            >
              <Sparkles className="w-3 h-3" />
              Apply {currentStyle} Preset
            </button>
          </div>

          {/* Skipped-fields notice */}
          {banner && (
            <div className="flex items-start justify-between gap-3 p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs">
              <div>
                <span className="font-semibold">Preset partially applied.</span>{" "}
                {banner.skippedCount} field{banner.skippedCount > 1 ? "s" : ""} you
                edited {banner.skippedCount > 1 ? "were" : "was"} kept as-is. To
                replace everything, click{" "}
                <button
                  type="button"
                  className="underline font-semibold"
                  onClick={() => applyPresets(currentStyle, true)}
                >
                  Apply {currentStyle} Preset
                </button>
                .
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="shrink-0 mt-0.5"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <CostField
              form={form}
              name="flightCost"
              label="Flights"
              helperText="Enter the total cost for the trip. We'll calculate your share if you're splitting costs."
              onUserEdit={markUserEdited}
            />

            <CostField
              form={form}
              name="lodgingCost"
              label="Lodging"
              helperText="Enter the total cost for the trip. We'll calculate your share if you're splitting costs."
              onUserEdit={markUserEdited}
            />

            <CostField
              form={form}
              name="foodCostPerDay"
              label="Food & Dining"
              helperText="Food and dining costs for the trip"
              toggleName="foodPerDay"
              toggleOptionA="Total budget"
              toggleOptionB="Per person/day"
              onUserEdit={markUserEdited}
            />

            <CostField
              form={form}
              name="transportationCost"
              label="Local Transportation"
              helperText="Enter the total cost for the trip. We'll calculate your share if you're splitting costs."
              onUserEdit={markUserEdited}
            />

            <CostField
              form={form}
              name="activitiesCost"
              label="Activities & Tours"
              helperText="Enter the total cost for the trip. We'll calculate your share if you're splitting costs."
              onUserEdit={markUserEdited}
            />

            <FormField
              control={form.control}
              name="shoppingCost"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Shopping & Misc</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                        $
                      </span>
                      <CurrencyInput
                        field={field}
                        className="bg-background pl-7"
                        onAfterChange={() => markUserEdited("shoppingCost")}
                      />
                    </div>
                  </FormControl>
                  <FormDescription className="text-xs">
                    Souvenirs, gifts, miscellaneous spending — total budget
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="pt-2 pb-1">
            <FormField
              control={form.control}
              name="emergencyBuffer"
              render={({ field }) => {
                const enabled = Number(field.value) > 0;
                return (
                  <FormItem className="rounded-xl border border-primary/15 bg-primary/[0.06] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <FormLabel className="mb-0 block text-sm font-semibold text-foreground">
                          Would you like to add an emergency buffer?
                        </FormLabel>
                      </div>
                      <FormControl>
                        <RadioGroup
                          value={enabled ? "yes" : "no"}
                          onValueChange={(v) => {
                            field.onChange(v === "yes" ? 10 : 0);
                            markUserEdited("emergencyBuffer");
                          }}
                          className="flex flex-col gap-2 sm:w-[230px]"
                        >
                          {(
                            [
                              { value: "no", label: "No, skip buffer" },
                              { value: "yes", label: "Yes, add a cushion" },
                            ] as const
                          ).map((opt) => (
                            <FormItem key={opt.value} className="space-y-0">
                              <FormControl>
                                <RadioGroupItem
                                  value={opt.value}
                                  className="sr-only"
                                />
                              </FormControl>
                              <FormLabel
                                className={cn(
                                  "block cursor-pointer rounded-lg border-2 px-3 py-2 text-xs transition-all duration-200",
                                  (opt.value === "yes") === enabled
                                    ? "border-primary bg-card font-semibold text-primary"
                                    : "border-border bg-card/60 text-muted-foreground hover:border-primary/40",
                                )}
                              >
                                {opt.label}
                              </FormLabel>
                            </FormItem>
                          ))}
                        </RadioGroup>
                      </FormControl>
                    </div>

                    {enabled && (
                      <div className="mt-4 border-t border-primary/15 pt-4">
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
                            value={[field.value]}
                            onValueChange={(vals) => {
                              field.onChange(vals[0]);
                              markUserEdited("emergencyBuffer");
                            }}
                            className="py-3"
                          />
                        </FormControl>
                        <FormDescription className="text-xs">
                          We recommend 10–15% to cover unexpected costs like
                          price changes, extra transportation, or last-minute
                          expenses.
                        </FormDescription>
                        <div className="mt-3 space-y-1.5 rounded-lg bg-card p-3 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">
                              Buffer Amount
                            </span>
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
                      </div>
                    )}
                    <FormMessage />
                  </FormItem>
                );
              }}
            />
          </div>
        </div>

        {/* Payments Made — available to all users (no premium gate). */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowPayments(v => !v)}
            className="w-full flex items-center justify-between border-b border-border pb-2"
          >
            <h3 className="text-base font-serif font-semibold text-primary flex items-center gap-2">
              <CreditCard className="w-4 h-4" />
              Payments Made
              <span className="text-xs font-sans font-normal text-muted-foreground">(optional)</span>
            </h3>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {totalPaidInForm > 0 && (
                <span className="text-primary font-semibold">{fmtAmt(totalPaidInForm)} paid</span>
              )}
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${showPayments ? "rotate-180" : ""}`}
              />
            </div>
          </button>

          {showPayments && (
            <div className="rounded-xl border border-border overflow-hidden">
                  {paymentRows.map(row => (
                    <div
                      key={row.field}
                      className="flex items-center gap-3 px-3 py-2.5 bg-card border-b border-border/60 last:border-b-0 hover:bg-muted/20 transition-colors"
                    >
                      <div
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground leading-none mb-0.5">
                          {row.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          of {fmtAmt(row.total)}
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
                              className="pl-5 h-8 text-sm bg-background"
                            />
                          </div>
                        )}
                      />
                    </div>
                  ))}
                  {totalPaidInForm > 0 && (
                    <div className="px-3 py-2.5 bg-muted/30 flex items-center justify-between">
                      <p className="text-xs font-medium text-muted-foreground">Total paid so far</p>
                      <div className="flex items-center gap-3">
                        <div className="w-20 h-1.5 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full transition-all duration-300"
                            style={{ width: `${overallPaymentPct}%` }}
                          />
                        </div>
                        <p className="text-xs font-semibold text-primary tabular-nums">
                          {fmtAmt(totalPaidInForm)}
                        </p>
                      </div>
                    </div>
                  )}
            </div>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full text-base h-12 mt-2 rounded-xl"
          data-testid="button-calculate"
        >
          <Calculator className="mr-2 h-5 w-5" /> {submitLabel}
        </Button>
      </form>
    </Form>
  );
}

/** Accepted typed-date formats, tried in order. */
const TYPED_DATE_FORMATS = [
  "MMM d, yyyy",
  "MMMM d, yyyy",
  "MMM d yyyy",
  "MMMM d yyyy",
  "MM/dd/yyyy",
  "M/d/yyyy",
  "M/d/yy",
  "yyyy-MM-dd",
  "MMM d",
  "MMMM d",
  "M/d",
];

/**
 * Parse a hand-typed date. Accepts common formats ("Apr 1, 2027", "4/1/2027",
 * "2027-04-01", even "Apr 1" — year defaults to the next occurrence so a
 * date without a year is never in the past).
 */
function parseTypedDate(text: string): Date | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const today = startOfDay(new Date());
  for (const f of TYPED_DATE_FORMATS) {
    const d = parse(trimmed, f, today);
    if (isValid(d)) {
      // Formats without a year resolve to the current year — if that's
      // already past, assume the user means next year.
      if (!/y/.test(f) && startOfDay(d) < today) {
        d.setFullYear(d.getFullYear() + 1);
      }
      return d;
    }
  }
  const fallback = new Date(trimmed);
  return isValid(fallback) ? fallback : null;
}

/**
 * Typed date entry for the travel-dates popover — lets users type their
 * departure/return dates as an alternative to clicking the calendar. Both
 * stay in sync: picking on the calendar fills the inputs, and a valid typed
 * date updates the calendar selection.
 */
function TypedDateRangeInputs({
  start,
  end,
  onRangeChange,
}: {
  start: Date | undefined;
  end: Date | undefined;
  onRangeChange: (from: Date | undefined, to: Date | undefined) => void;
}) {
  const fmt = (d: Date | undefined) => (d ? format(d, "MMM d, yyyy") : "");
  const [startText, setStartText] = useState(fmt(start));
  const [endText, setEndText] = useState(fmt(end));
  const [error, setError] = useState<string | null>(null);

  // Reflect calendar picks (or external resets) back into the inputs.
  useEffect(() => {
    setStartText(fmt(start));
  }, [start?.getTime()]);
  useEffect(() => {
    setEndText(fmt(end));
  }, [end?.getTime()]);

  function commit(which: "start" | "end", text: string) {
    const trimmed = text.trim();
    const today = startOfDay(new Date());

    if (!trimmed) {
      // Clearing an input clears that side of the range.
      if (which === "start") onRangeChange(undefined, undefined);
      else onRangeChange(start, undefined);
      setError(null);
      return;
    }

    const parsed = parseTypedDate(trimmed);
    if (!parsed) {
      setError("Couldn't read that date — try a format like Apr 1, 2027.");
      return;
    }
    if (startOfDay(parsed) < today) {
      setError("Travel dates can't be in the past.");
      return;
    }

    setError(null);
    if (which === "start") {
      // Keep the return date only if it still comes after the new departure.
      const keepEnd = end && startOfDay(end) > startOfDay(parsed) ? end : undefined;
      onRangeChange(parsed, keepEnd);
    } else {
      if (start && startOfDay(parsed) <= startOfDay(start)) {
        setError("Return date must be after the departure date.");
        return;
      }
      onRangeChange(start, parsed);
    }
  }

  const inputProps = (which: "start" | "end") => ({
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => commit(which, e.target.value),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit(which, (e.target as HTMLInputElement).value);
      }
    },
  });

  return (
    <div className="border-b border-border p-3">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
            Departure
          </label>
          <Input
            value={startText}
            onChange={(e) => setStartText(e.target.value)}
            placeholder="Apr 1, 2027"
            className="h-8 text-sm"
            data-testid="input-start-date"
            {...inputProps("start")}
          />
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
            Return
          </label>
          <Input
            value={endText}
            onChange={(e) => setEndText(e.target.value)}
            placeholder="Apr 12, 2027"
            className="h-8 text-sm"
            data-testid="input-return-date"
            {...inputProps("end")}
          />
        </div>
      </div>
      {error && (
        <p className="mt-1.5 text-xs text-destructive" data-testid="text-date-input-error">
          {error}
        </p>
      )}
    </div>
  );
}
