interface BrandIconProps {
  className?: string;
  size?: number;
  title?: string;
  /**
   * Fill color of the location pin. Defaults to brand terracotta.
   * Use a high-contrast value (e.g. cream "#F6F1EB") when the icon
   * sits on a terracotta / dark background.
   */
  pinColor?: string;
  /** Color of the small dot inside the pin. Defaults to brand cream. */
  pinDotColor?: string;
}

export function BrandIcon({
  className,
  size = 32,
  title = "MyTravelPal",
  pinColor = "#C96B43",
  pinDotColor = "#F6F1EB",
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      className={className}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      {/* Globe ring */}
      <circle
        cx="20"
        cy="28"
        r="14"
        stroke="currentColor"
        strokeWidth="2"
      />
      {/* Equator */}
      <path
        d="M6 28 H34"
        stroke="currentColor"
        strokeWidth="1.25"
        opacity="0.45"
      />
      {/* Meridian */}
      <ellipse
        cx="20"
        cy="28"
        rx="5"
        ry="14"
        stroke="currentColor"
        strokeWidth="1.25"
        opacity="0.5"
      />
      {/* Continent shapes */}
      <path
        d="M10 22c1-1 3-1 4 1 1 2-1 3 0 4s-2 3-4 2-2-5 0-7z"
        fill="currentColor"
      />
      <path
        d="M22 22c2-1 5 0 5 2s-1 3 1 5-1 5-3 5-4-1-4-3 0-3-1-4-1-4 2-5z"
        fill="currentColor"
      />
      <path
        d="M16 36c1-1 3 0 3 2s-3 2-4 1 0-2 1-3z"
        fill="currentColor"
        opacity="0.85"
      />
      {/* Location pin */}
      <path
        d="M34 4c-3.31 0-6 2.69-6 6 0 4.5 6 11 6 11s6-6.5 6-11c0-3.31-2.69-6-6-6z"
        fill={pinColor}
      />
      <circle cx="34" cy="10" r="2.25" fill={pinDotColor} />
    </svg>
  );
}

interface BrandLockupProps {
  className?: string;
  iconSize?: number;
  textClassName?: string;
  accentClassName?: string;
  showTagline?: boolean;
  taglineClassName?: string;
}

/**
 * Full logo: globe + pin icon + "MyTravelPal" wordmark
 * (with terracotta "Pal" accent). Optional tagline below.
 */
export function BrandLockup({
  className = "",
  iconSize = 36,
  textClassName = "text-foreground",
  accentClassName = "text-[#C96B43]",
  showTagline = false,
  taglineClassName = "text-[#2F7A78]",
}: BrandLockupProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <BrandIcon size={iconSize} className={textClassName} />
      <div className="flex flex-col leading-none">
        <span
          className={`font-serif font-bold tracking-tight text-xl ${textClassName}`}
        >
          MyTravel<span className={accentClassName}>Pal</span>
        </span>
        {showTagline && (
          <span
            className={`text-[10px] font-semibold uppercase tracking-[0.18em] mt-1 ${taglineClassName}`}
          >
            Plan smarter. Travel confidently.
          </span>
        )}
      </div>
    </div>
  );
}

export const BRAND_TAGLINE = "Plan smarter. Travel confidently.";
