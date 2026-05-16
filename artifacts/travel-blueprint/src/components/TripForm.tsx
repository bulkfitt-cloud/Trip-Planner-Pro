import { UseFormReturn, useWatch } from "react-hook-form";
import { TripFormData } from "@/lib/schema";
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
import { CalendarIcon, Calculator } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

interface TripFormProps {
  form: UseFormReturn<TripFormData>;
  onSubmit: (data: TripFormData) => void;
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
  name: keyof TripFormData;
  label: string;
  helperText: string;
  toggleName?: keyof TripFormData;
  toggleOptionA?: string;
  toggleOptionB?: string;
}

function CostField({
  form,
  name,
  label,
  helperText,
  toggleName,
  toggleOptionA,
  toggleOptionB,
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
                    onChange={toggleField.onChange}
                  />
                )}
              />
            )}
          </div>
          <FormControl>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
              <Input
                type="number"
                min="0"
                {...field}
                className="bg-background pl-7"
              />
            </div>
          </FormControl>
          <FormDescription className="text-xs mt-1">
            {toggleName
              ? toggleValue
                ? toggleOptionB === "Per night"
                  ? `Per night — multiplied by ${form.getValues("tripLength")} nights`
                  : `Per person — multiplied by ${form.getValues("travelers")} travelers`
                : "Total for all travelers / entire stay"
              : helperText}
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function TripForm({ form, onSubmit }: TripFormProps) {
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

        {/* Basic Info */}
        <div className="space-y-3">
          <h3 className="text-base font-serif font-semibold text-primary border-b border-border pb-2">
            The Basics
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="destination"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Destination</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Kyoto, Japan" {...field} className="bg-background" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="startDate"
              render={({ field }) => (
                <FormItem className="flex flex-col justify-end">
                  <FormLabel>Departure Date</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full pl-3 text-left font-normal bg-background",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="tripLength"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Trip Length</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input type="number" min="1" {...field} className="bg-background pr-14" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">days</span>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="travelers"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Travelers</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input type="number" min="1" {...field} className="bg-background pr-20" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">people</span>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* Savings & Style */}
        <div className="space-y-3">
          <h3 className="text-base font-serif font-semibold text-primary border-b border-border pb-2">
            Savings & Style
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="amountSaved"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount Already Saved</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                      <Input type="number" min="0" step="0.01" {...field} className="bg-background pl-7" />
                    </div>
                  </FormControl>
                  <FormDescription className="text-xs">Combined total across all travelers</FormDescription>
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
                      {["Budget", "Balanced", "Luxury"].map((style) => (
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
                      ))}
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* Estimated Costs */}
        <div className="space-y-3">
          <h3 className="text-base font-serif font-semibold text-primary border-b border-border pb-2">
            Estimated Costs
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CostField
              form={form}
              name="flightCost"
              label="Flights"
              helperText="Total round-trip airfare for all travelers"
              toggleName="flightPerPerson"
              toggleOptionA="Total"
              toggleOptionB="Per person"
            />

            <CostField
              form={form}
              name="lodgingCost"
              label="Lodging"
              helperText="Total accommodation cost for the entire stay"
              toggleName="lodgingPerNight"
              toggleOptionA="Total stay"
              toggleOptionB="Per night"
            />

            <FormField
              control={form.control}
              name="foodCostPerDay"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Food & Dining</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                      <Input type="number" min="0" {...field} className="bg-background pl-7" />
                    </div>
                  </FormControl>
                  <FormDescription className="text-xs">
                    Per person per day — multiplied by {form.watch("travelers")} travelers &times; {form.watch("tripLength")} days
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <CostField
              form={form}
              name="transportationCost"
              label="Local Transportation"
              helperText="Trains, taxis, rideshares within the destination"
              toggleName="transportationPerPerson"
              toggleOptionA="Total"
              toggleOptionB="Per person"
            />

            <CostField
              form={form}
              name="activitiesCost"
              label="Activities & Tours"
              helperText="Excursions, entry fees, guided tours"
              toggleName="activitiesPerPerson"
              toggleOptionA="Total"
              toggleOptionB="Per person"
            />

            <FormField
              control={form.control}
              name="shoppingCost"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Shopping & Misc</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                      <Input type="number" min="0" {...field} className="bg-background pl-7" />
                    </div>
                  </FormControl>
                  <FormDescription className="text-xs">Souvenirs, gifts, miscellaneous spending — total budget</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="pt-2 pb-1">
            <FormField
              control={form.control}
              name="emergencyBuffer"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex justify-between items-center">
                    <span>Emergency Buffer</span>
                    <span className="text-primary font-semibold tabular-nums">{field.value}%</span>
                  </FormLabel>
                  <FormControl>
                    <Slider
                      min={0}
                      max={30}
                      step={1}
                      value={[field.value]}
                      onValueChange={(vals) => field.onChange(vals[0])}
                      className="py-3"
                    />
                  </FormControl>
                  <FormDescription className="text-xs">
                    Added on top of your total as a cushion for unexpected expenses — recommended 10–15%
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full text-base h-12 mt-2 rounded-xl"
          data-testid="button-calculate"
        >
          <Calculator className="mr-2 h-5 w-5" /> Calculate My Trip
        </Button>
      </form>
    </Form>
  );
}
