/**
 * Smart Destination System — destination database + lookup, search, matching,
 * validation, and image resolution.
 *
 * Images live in `src/assets/destinations/` and are bundled (hashed +
 * cache-friendly) by Vite via import.meta.glob. Image fallback priority:
 *   1. Exact destination photo (e.g. kyoto-japan.jpg)
 *   2. Country photo (e.g. country-japan.jpg)
 *   3. (caller renders a neutral travel gradient when no URL is returned)
 */

export interface DestinationEntry {
  id: string;
  destinationName: string;
  country: string;
  flag: string;
  /** Image slug; resolves to `${imageKey}.jpg|png|...` if a photo exists. */
  imageKey: string;
  aliases: string[];
  keywords: string[];
}

interface CountryInfo {
  /** Canonical country name as stored on entries. */
  name: string;
  flag: string;
  /** Image slug for the country-level fallback photo. */
  imageSlug: string;
  /** Lowercased names/aliases used to detect a country in free text. */
  match: string[];
  /** Two example "City, Country" strings for the validation hint. */
  examples: [string, string];
}

const COUNTRIES: CountryInfo[] = [
  { name: "Japan", flag: "🇯🇵", imageSlug: "country-japan", match: ["japan"], examples: ["Kyoto, Japan", "Tokyo, Japan"] },
  { name: "Italy", flag: "🇮🇹", imageSlug: "country-italy", match: ["italy", "italia"], examples: ["Rome, Italy", "Venice, Italy"] },
  { name: "France", flag: "🇫🇷", imageSlug: "country-france", match: ["france"], examples: ["Paris, France", "Nice, France"] },
  { name: "Spain", flag: "🇪🇸", imageSlug: "country-spain", match: ["spain", "españa", "espana"], examples: ["Barcelona, Spain", "Madrid, Spain"] },
  { name: "Portugal", flag: "🇵🇹", imageSlug: "country-portugal", match: ["portugal"], examples: ["Lisbon, Portugal", "Porto, Portugal"] },
  { name: "Thailand", flag: "🇹🇭", imageSlug: "country-thailand", match: ["thailand"], examples: ["Bangkok, Thailand", "Phuket, Thailand"] },
  { name: "Greece", flag: "🇬🇷", imageSlug: "country-greece", match: ["greece"], examples: ["Athens, Greece", "Santorini, Greece"] },
  { name: "Netherlands", flag: "🇳🇱", imageSlug: "country-netherlands", match: ["netherlands", "holland"], examples: ["Amsterdam, Netherlands", "Rotterdam, Netherlands"] },
  { name: "Mexico", flag: "🇲🇽", imageSlug: "country-mexico", match: ["mexico", "méxico"], examples: ["Cancun, Mexico", "Mexico City, Mexico"] },
  { name: "Indonesia", flag: "🇮🇩", imageSlug: "country-indonesia", match: ["indonesia"], examples: ["Bali, Indonesia", "Jakarta, Indonesia"] },
  { name: "United Arab Emirates", flag: "🇦🇪", imageSlug: "country-uae", match: ["united arab emirates", "uae", "emirates"], examples: ["Dubai, United Arab Emirates", "Abu Dhabi, United Arab Emirates"] },
  { name: "United States", flag: "🇺🇸", imageSlug: "country-united-states", match: ["united states", "united states of america", "usa", "america"], examples: ["New York, United States", "Miami, United States"] },
];

const COUNTRY_BY_NAME = new Map(COUNTRIES.map((c) => [c.name.toLowerCase(), c]));

function d(
  destinationName: string,
  country: string,
  imageKey: string,
  aliases: string[] = [],
  keywords: string[] = [],
): DestinationEntry {
  const c = COUNTRY_BY_NAME.get(country.toLowerCase());
  return {
    id: imageKey,
    destinationName,
    country,
    flag: c?.flag ?? "",
    imageKey,
    aliases,
    keywords,
  };
}

export const DESTINATIONS: DestinationEntry[] = [
  // Japan
  d("Tokyo", "Japan", "tokyo-japan", [], ["shibuya", "skyline", "japan", "asia"]),
  d("Kyoto", "Japan", "kyoto-japan", ["Kyoto Prefecture"], ["temple", "geisha", "shrine", "japan", "asia"]),
  d("Osaka", "Japan", "osaka-japan", [], ["castle", "food", "japan", "asia"]),
  d("Nara", "Japan", "nara-japan", [], ["deer", "temple", "japan", "asia"]),
  // Italy
  d("Rome", "Italy", "rome-italy", ["Roma"], ["colosseum", "italy", "europe"]),
  d("Venice", "Italy", "venice-italy", ["Venezia"], ["canal", "gondola", "italy", "europe"]),
  d("Florence", "Italy", "florence-italy", ["Firenze"], ["renaissance", "duomo", "italy", "europe"]),
  d("Milan", "Italy", "milan-italy", ["Milano"], ["fashion", "italy", "europe"]),
  d("Amalfi Coast", "Italy", "amalfi-coast-italy", ["Amalfi", "Positano"], ["coast", "beach", "italy", "europe"]),
  // France
  d("Paris", "France", "paris-france", [], ["eiffel", "france", "europe", "romance"]),
  d("Nice", "France", "nice-france", [], ["riviera", "beach", "france", "europe"]),
  // Spain
  d("Barcelona", "Spain", "barcelona-spain", [], ["gaudi", "beach", "spain", "europe"]),
  d("Madrid", "Spain", "madrid-spain", [], ["spain", "europe"]),
  d("Seville", "Spain", "seville-spain", ["Sevilla"], ["spain", "europe", "flamenco"]),
  // Portugal
  d("Lisbon", "Portugal", "lisbon-portugal", ["Lisboa"], ["portugal", "europe", "tram"]),
  d("Porto", "Portugal", "porto-portugal", ["Oporto"], ["portugal", "europe", "wine"]),
  // Thailand
  d("Bangkok", "Thailand", "bangkok-thailand", [], ["temple", "thailand", "asia"]),
  d("Phuket", "Thailand", "phuket-thailand", [], ["beach", "island", "thailand", "asia"]),
  d("Chiang Mai", "Thailand", "chiang-mai-thailand", [], ["temple", "thailand", "asia"]),
  // Greece
  d("Athens", "Greece", "athens-greece", [], ["acropolis", "parthenon", "greece", "europe"]),
  d("Santorini", "Greece", "santorini-greece", [], ["island", "beach", "greece", "europe"]),
  d("Mykonos", "Greece", "mykonos-greece", [], ["island", "beach", "greece", "europe"]),
  // Netherlands
  d("Amsterdam", "Netherlands", "amsterdam-netherlands", [], ["canal", "netherlands", "europe"]),
  // Mexico
  d("Cancun", "Mexico", "cancun-mexico", ["Cancún"], ["beach", "mexico", "caribbean"]),
  d("Mexico City", "Mexico", "mexico-city-mexico", ["CDMX", "Ciudad de Mexico"], ["mexico"]),
  // Indonesia
  d("Bali", "Indonesia", "bali-indonesia", ["Ubud", "Denpasar"], ["beach", "indonesia", "asia", "island"]),
  // United Arab Emirates
  d("Dubai", "United Arab Emirates", "dubai-uae", [], ["skyline", "uae", "desert"]),
  // United States
  d("New York", "United States", "new-york-united-states", ["NYC", "New York City", "Manhattan"], ["usa", "america"]),
  d("Los Angeles", "United States", "los-angeles-united-states", ["LA"], ["usa", "california", "america"]),
  d("Miami", "United States", "miami-united-states", [], ["usa", "beach", "florida", "america"]),
  d("Las Vegas", "United States", "las-vegas-united-states", ["Vegas"], ["usa", "nevada", "america"]),
  d("Orlando", "United States", "orlando-united-states", [], ["usa", "disney", "florida", "america"]),
];

/* ----------------------------- Image resolution ---------------------------- */

const imageModules = import.meta.glob(
  "../assets/destinations/*.{jpg,jpeg,png,webp}",
  { eager: true, import: "default" },
) as Record<string, string>;

const imageByFile: Record<string, string> = {};
for (const [p, url] of Object.entries(imageModules)) {
  const file = p.split("/").pop();
  if (file) imageByFile[file] = url;
}

function slugUrl(slug?: string): string | undefined {
  if (!slug) return undefined;
  return (
    imageByFile[`${slug}.jpg`] ??
    imageByFile[`${slug}.jpeg`] ??
    imageByFile[`${slug}.png`] ??
    imageByFile[`${slug}.webp`]
  );
}

function entryImage(entry: DestinationEntry): string | undefined {
  const exact = slugUrl(entry.imageKey);
  if (exact) return exact;
  const country = COUNTRY_BY_NAME.get(entry.country.toLowerCase());
  return slugUrl(country?.imageSlug);
}

/* -------------------------------- Matching --------------------------------- */

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Resolve a free-text destination string to a database entry, if any. */
export function findDestination(input: string | undefined | null): DestinationEntry | undefined {
  if (!input) return undefined;
  const q = norm(input);
  if (!q) return undefined;

  let e = DESTINATIONS.find((x) => norm(`${x.destinationName}, ${x.country}`) === q);
  if (e) return e;

  e = DESTINATIONS.find((x) => norm(x.destinationName) === q);
  if (e) return e;

  e = DESTINATIONS.find((x) => x.aliases.some((a) => norm(a) === q));
  if (e) return e;

  // "City, anything" — match on the part before the first comma.
  const head = q.split(",")[0].trim();
  if (head) {
    e = DESTINATIONS.find(
      (x) => norm(x.destinationName) === head || x.aliases.some((a) => norm(a) === head),
    );
    if (e) return e;
  }
  return undefined;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = new Map<string, RegExp>();
function matchesWord(haystack: string, needle: string): boolean {
  let re = wordRe.get(needle);
  if (!re) {
    re = new RegExp(`(?:^|[^a-z])${escapeRe(needle)}(?:[^a-z]|$)`);
    wordRe.set(needle, re);
  }
  return re.test(haystack);
}

function detectCountry(input: string): CountryInfo | undefined {
  const q = norm(input);
  if (!q) return undefined;
  // Prefer a whole-string country name, then a whole-word contained match
  // (word boundaries avoid false positives like "usa" inside other words).
  return (
    COUNTRIES.find((c) => c.match.includes(q)) ??
    COUNTRIES.find((c) => c.match.some((m) => matchesWord(q, m)))
  );
}

/**
 * Resolve the best available image URL for a destination string.
 * Returns undefined when nothing matches (caller shows a gradient fallback).
 */
export function destinationImage(input: string | undefined | null): string | undefined {
  if (!input) return undefined;
  const entry = findDestination(input);
  if (entry) return entryImage(entry);
  const country = detectCountry(input);
  return slugUrl(country?.imageSlug);
}

/** Canonical "City, Country" label for a database entry. */
export function formatDestination(entry: DestinationEntry): string {
  return `${entry.destinationName}, ${entry.country}`;
}

/** Image URL for a specific entry (used by the autocomplete thumbnails). */
export function entryImageUrl(entry: DestinationEntry): string | undefined {
  return entryImage(entry);
}

/* --------------------------------- Search ---------------------------------- */

/** Ranked autocomplete suggestions for the destination input. */
export function searchDestinations(input: string, limit = 6): DestinationEntry[] {
  const q = norm(input);
  if (!q) return [];
  const scored: { entry: DestinationEntry; score: number }[] = [];

  for (const entry of DESTINATIONS) {
    const city = norm(entry.destinationName);
    const country = norm(entry.country);
    const aliases = entry.aliases.map(norm);
    const keywords = entry.keywords.map(norm);

    let score = -1;
    if (city === q) score = 100;
    else if (city.startsWith(q)) score = 85;
    else if (aliases.some((a) => a === q || a.startsWith(q))) score = 72;
    else if (city.includes(q)) score = 58;
    else if (country.startsWith(q)) score = 44;
    else if (country.includes(q)) score = 32;
    else if (keywords.some((k) => k.startsWith(q))) score = 24;
    else if (keywords.some((k) => k.includes(q))) score = 14;

    if (score >= 0) scored.push({ entry, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.entry.destinationName.localeCompare(b.entry.destinationName),
  );
  return scored.slice(0, limit).map((s) => s.entry);
}

/* ------------------------------- Validation -------------------------------- */

/**
 * If the user typed only a country (no matching city/region), return a friendly
 * hint encouraging "City, Country" format. Returns null otherwise. Never blocks
 * submission — manual entry is always allowed.
 */
export function countryOnlyHint(input: string | undefined | null): string | null {
  if (!input) return null;
  const q = norm(input);
  if (!q) return null;
  if (findDestination(input)) return null; // a real city/region matched — fine

  const country = COUNTRIES.find((c) => c.match.includes(q));
  if (!country) return null;
  const [a, b] = country.examples;
  return `For the best trip estimates, choose a city or region such as ${a} or ${b}.`;
}
