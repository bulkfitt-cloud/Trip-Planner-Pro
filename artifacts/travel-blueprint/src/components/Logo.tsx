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
        strokeWidth="2.5"
        fill="none"
      />
      {/* Equator */}
      <path
        d="M6 28 H34"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Meridian */}
      <ellipse
        cx="20"
        cy="28"
        rx="5.5"
        ry="14"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
      />
      {/* Location pin */}
      <path
        d="M34 3.5c-3.59 0-6.5 2.91-6.5 6.5 0 4.75 6.5 11.5 6.5 11.5s6.5-6.75 6.5-11.5c0-3.59-2.91-6.5-6.5-6.5z"
        fill={pinColor}
      />
      <circle cx="34" cy="10" r="2.4" fill={pinDotColor} />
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
