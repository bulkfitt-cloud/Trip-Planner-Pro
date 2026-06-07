import { useEffect, useId, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  searchDestinations,
  entryImageUrl,
  formatDestination,
  type DestinationEntry,
} from "@/lib/destinations";

interface DestinationAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
  name?: string;
}

/**
 * Destination input with an image-rich autocomplete dropdown. Selecting a
 * suggestion saves the canonical "City, Country" string. Manual entry is always
 * permitted (the user can type anything and move on).
 */
export function DestinationAutocomplete({
  value,
  onChange,
  onBlur,
  placeholder,
  className,
  name,
}: DestinationAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [touched, setTouched] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  // Only show suggestions after the user edits the field, so a pre-filled value
  // (e.g. when editing a saved trip) doesn't pop the dropdown on mount.
  const suggestions = touched && open ? searchDestinations(value) : [];
  const showList = suggestions.length > 0;

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  useEffect(() => {
    setHighlight(0);
  }, [value]);

  function select(entry: DestinationEntry) {
    onChange(formatDestination(entry));
    setOpen(false);
    setTouched(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showList) {
      if (e.key === "ArrowDown") {
        setTouched(true);
        setOpen(true);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => (h + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => (h - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      select(suggestions[highlight]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <Input
        name={name}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        className={className}
        onChange={(e) => {
          onChange(e.target.value);
          setTouched(true);
          setOpen(true);
        }}
        onFocus={() => {
          if (touched) setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      />

      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1.5 max-h-72 w-full overflow-auto rounded-2xl border border-border bg-popover p-1.5 shadow-lg"
        >
          {suggestions.map((entry, i) => {
            const img = entryImageUrl(entry);
            const active = i === highlight;
            return (
              <li key={entry.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  data-testid={`destination-option-${entry.id}`}
                  // onMouseDown (not onClick) so it fires before the input blur.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    select(entry);
                  }}
                  onMouseEnter={() => setHighlight(i)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors",
                    active ? "bg-primary/10" : "hover:bg-muted",
                  )}
                >
                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {img ? (
                      <img
                        src={img}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/25 to-secondary/20">
                        <MapPin className="h-4 w-4 text-primary/50" />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {entry.destinationName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {entry.country}
                    </span>
                  </span>
                  {entry.flag && (
                    <span className="shrink-0 text-base leading-none" aria-hidden="true">
                      {entry.flag}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
