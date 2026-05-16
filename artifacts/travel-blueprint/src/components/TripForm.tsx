import { UseFormReturn } from "react-hook-form";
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

export function TripForm({ form, onSubmit }: TripFormProps) {
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        
        {/* Basic Info */}
        <div className="space-y-4">
          <h3 className="text-lg font-serif font-semibold text-primary border-b border-border pb-2">The Basics</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                  <FormLabel>Start Date</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant={"outline"}
                          className={cn(
                            "w-full pl-3 text-left font-normal bg-background",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          {field.value ? (
                            format(field.value, "PPP")
                          ) : (
                            <span>Pick a date</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(date) =>
                          date < new Date(new Date().setHours(0, 0, 0, 0))
                        }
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
                  <FormLabel>Trip Length (Days)</FormLabel>
                  <FormControl>
                    <Input type="number" min="1" {...field} className="bg-background" />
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
                  <FormLabel>Number of Travelers</FormLabel>
                  <FormControl>
                    <Input type="number" min="1" {...field} className="bg-background" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* Current Financials */}
        <div className="space-y-4">
          <h3 className="text-lg font-serif font-semibold text-primary border-b border-border pb-2">Savings & Style</h3>
          
          <div className="grid grid-cols-1 gap-6">
            <FormField
              control={form.control}
              name="amountSaved"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Current Amount Saved ($)</FormLabel>
                  <FormControl>
                    <Input type="number" min="0" step="0.01" {...field} className="bg-background max-w-xs" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="budgetStyle"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel>Budget Style</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="flex flex-col sm:flex-row gap-4"
                    >
                      {["Budget", "Balanced", "Luxury"].map((style) => (
                        <FormItem key={style} className="flex items-center space-x-0 space-y-0">
                          <FormControl>
                            <RadioGroupItem value={style} className="sr-only" />
                          </FormControl>
                          <FormLabel className={cn(
                            "cursor-pointer flex-1 text-center py-3 px-6 rounded-xl border-2 transition-all duration-200",
                            field.value === style 
                              ? "border-primary bg-primary/5 text-primary font-medium" 
                              : "border-border hover:border-primary/50 text-muted-foreground"
                          )}>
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

        {/* Expenses Estimates */}
        <div className="space-y-4">
          <h3 className="text-lg font-serif font-semibold text-primary border-b border-border pb-2">Estimated Costs</h3>
          <p className="text-sm text-muted-foreground mb-4">Enter total costs for the entire trip unless specified otherwise.</p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
            <FormField control={form.control} name="flightCost" render={({ field }) => (
              <FormItem><FormLabel>Flights ($)</FormLabel><FormControl><Input type="number" min="0" {...field} className="bg-background" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="lodgingCost" render={({ field }) => (
              <FormItem><FormLabel>Lodging ($)</FormLabel><FormControl><Input type="number" min="0" {...field} className="bg-background" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="foodCostPerDay" render={({ field }) => (
              <FormItem><FormLabel>Food (Per Person/Day) ($)</FormLabel><FormControl><Input type="number" min="0" {...field} className="bg-background" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="transportationCost" render={({ field }) => (
              <FormItem><FormLabel>Local Transit ($)</FormLabel><FormControl><Input type="number" min="0" {...field} className="bg-background" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="activitiesCost" render={({ field }) => (
              <FormItem><FormLabel>Activities & Tours ($)</FormLabel><FormControl><Input type="number" min="0" {...field} className="bg-background" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="shoppingCost" render={({ field }) => (
              <FormItem><FormLabel>Shopping & Misc ($)</FormLabel><FormControl><Input type="number" min="0" {...field} className="bg-background" /></FormControl><FormMessage /></FormItem>
            )} />
          </div>
          
          <div className="pt-4 max-w-md">
            <FormField
              control={form.control}
              name="emergencyBuffer"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex justify-between">
                    <span>Emergency Buffer</span>
                    <span className="text-primary font-medium">{field.value}%</span>
                  </FormLabel>
                  <FormControl>
                    <Slider
                      min={0}
                      max={30}
                      step={1}
                      value={[field.value]}
                      onValueChange={(vals) => field.onChange(vals[0])}
                      className="py-4"
                    />
                  </FormControl>
                  <FormDescription>Extra padding for unexpected expenses.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <Button type="submit" size="lg" className="w-full text-lg h-14 mt-8 rounded-xl">
          <Calculator className="mr-2 h-5 w-5" /> Calculate My Trip
        </Button>
      </form>
    </Form>
  );
}
