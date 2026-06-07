import { useState } from "react";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { destinationImage } from "@/lib/destinations";

function toTitleCase(str: string): string {
  return str.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

interface DestinationImageProps {
  destination: string;
  className?: string;
  alt?: string;
  /** Load eagerly (use for above-the-fold hero images). Defaults to lazy. */
  eager?: boolean;
  /** Optional last-resort image used when no destination/country photo exists. */
  fallbackSrc?: string;
}

/**
 * Renders the best available photo for a destination with graceful fallback:
 * exact destination photo → country photo → optional fallbackSrc → branded
 * gradient. Images are lazy-loaded and browser-cached by default.
 */
export function DestinationImage({
  destination,
  className,
  alt,
  eager,
  fallbackSrc,
}: DestinationImageProps) {
  const resolved = destinationImage(destination) ?? fallbackSrc;
  const [errored, setErrored] = useState(false);

  if (!resolved || errored) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-gradient-to-br from-primary/30 via-secondary/20 to-primary/10",
          className,
        )}
        aria-hidden="true"
      >
        <MapPin className="h-1/4 max-h-8 w-auto text-primary/40" />
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt ?? toTitleCase(destination)}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}
