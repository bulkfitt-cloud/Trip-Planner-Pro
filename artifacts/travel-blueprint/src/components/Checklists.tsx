import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChecklistItem, defaultPackingItems, defaultBookingItems } from "@/lib/schema";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, CheckCircle2, Circle } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

export function Checklists() {
  const [packingItems, setPackingItems] = useState<ChecklistItem[]>(defaultPackingItems);
  const [bookingItems, setBookingItems] = useState<ChecklistItem[]>(defaultBookingItems);
  
  const [newPackingText, setNewPackingText] = useState("");
  const [newBookingText, setNewBookingText] = useState("");

  const toggleItem = (list: ChecklistItem[], setList: (items: ChecklistItem[]) => void, id: string) => {
    setList(list.map(item => item.id === id ? { ...item, checked: !item.checked } : item));
  };

  const deleteItem = (list: ChecklistItem[], setList: (items: ChecklistItem[]) => void, id: string) => {
    setList(list.filter(item => item.id !== id));
  };

  const addItem = (list: ChecklistItem[], setList: (items: ChecklistItem[]) => void, text: string, setText: (t: string) => void) => {
    if (!text.trim()) return;
    setList([...list, { id: Math.random().toString(36).substring(7), text: text.trim(), checked: false }]);
    setText("");
  };

  const renderList = (
    items: ChecklistItem[], 
    setItems: (items: ChecklistItem[]) => void, 
    newItemText: string, 
    setNewItemText: (t: string) => void
  ) => {
    const total = items.length;
    const completed = items.filter(i => i.checked).length;
    const progress = total === 0 ? 0 : (completed / total) * 100;
    
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-4 mb-6">
          <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
            <motion.div 
              className="h-full bg-primary" 
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.5, ease: "easeOut" }}
            />
          </div>
          <span className="text-sm font-medium text-muted-foreground w-12 text-right">
            {completed}/{total}
          </span>
        </div>
        
        <div className="space-y-2 print:hidden">
          <AnimatePresence>
            {items.map((item) => (
              <motion.div 
                key={item.id}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className={cn(
                  "flex items-center justify-between p-3 rounded-xl border transition-all",
                  item.checked ? "bg-muted/30 border-transparent" : "bg-card border-border shadow-sm hover:border-primary/30"
                )}
              >
                <div className="flex items-center gap-3 flex-1 cursor-pointer" onClick={() => toggleItem(items, setItems, item.id)}>
                  <button 
                    className="flex-shrink-0 text-primary transition-colors hover:text-primary/80 focus:outline-none"
                    aria-label={item.checked ? "Mark as incomplete" : "Mark as complete"}
                  >
                    {item.checked ? (
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                    ) : (
                      <Circle className="w-5 h-5 text-muted-foreground" />
                    )}
                  </button>
                  <span className={cn(
                    "transition-all duration-200",
                    item.checked ? "line-through text-muted-foreground" : "text-foreground font-medium"
                  )}>
                    {item.text}
                  </span>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-0 md:opacity-100 group-hover:opacity-100 transition-opacity"
                  onClick={() => deleteItem(items, setItems, item.id)}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        
        {/* Print view for lists */}
        <div className="hidden print:block space-y-2">
          {items.map(item => (
            <div key={item.id} className="flex items-center gap-2 py-1">
              <div className="w-4 h-4 border border-black rounded-sm print-color-adjust-exact" style={{ backgroundColor: item.checked ? '#e5e7eb' : 'white' }}>
                {item.checked && <span className="block w-full h-full text-center leading-none">✓</span>}
              </div>
              <span className={item.checked ? "line-through text-gray-500" : ""}>{item.text}</span>
            </div>
          ))}
        </div>

        <form 
          className="flex gap-2 pt-4 print:hidden"
          onSubmit={(e) => {
            e.preventDefault();
            addItem(items, setItems, newItemText, setNewItemText);
          }}
        >
          <Input 
            value={newItemText} 
            onChange={(e) => setNewItemText(e.target.value)}
            placeholder="Add new item..."
            className="flex-1 bg-background"
          />
          <Button type="submit" variant="secondary">
            <Plus className="w-4 h-4 mr-2" /> Add
          </Button>
        </form>
      </div>
    );
  };

  return (
    <div className="bg-card shadow-xl rounded-2xl p-6 sm:p-8 border border-border">
      <h2 className="text-2xl font-serif font-bold mb-6 text-foreground">Trip Checklists</h2>
      
      <Accordion type="multiple" defaultValue={["packing", "booking"]} className="w-full space-y-4">
        <AccordionItem value="booking" className="border rounded-xl px-4 overflow-hidden bg-background">
          <AccordionTrigger className="hover:no-underline py-4">
            <div className="flex items-center gap-2 text-lg font-medium">
              <span className="text-primary font-serif">1.</span> Booking & Prep
            </div>
          </AccordionTrigger>
          <AccordionContent className="pb-4">
            {renderList(bookingItems, setBookingItems, newBookingText, setNewBookingText)}
          </AccordionContent>
        </AccordionItem>
        
        <AccordionItem value="packing" className="border rounded-xl px-4 overflow-hidden bg-background">
          <AccordionTrigger className="hover:no-underline py-4">
            <div className="flex items-center gap-2 text-lg font-medium">
              <span className="text-primary font-serif">2.</span> Packing
            </div>
          </AccordionTrigger>
          <AccordionContent className="pb-4">
            {renderList(packingItems, setPackingItems, newPackingText, setNewPackingText)}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
