import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Svg,
  Path,
  Circle,
  G,
  Rect,
  Defs,
  LinearGradient,
  Stop,
  Line,
} from "@react-pdf/renderer";
import { format } from "date-fns";
import type { TripFormData } from "@/lib/schema";
import { calculateTripFinances } from "@/lib/calculations";
import {
  getAffordabilityRating,
  getDashboardInsights,
  getExpenseInsights,
  getTimelineSteps,
  generatePrepChecklist,
  getDailySpendingGuide,
  getFinalSummary,
  getReadinessScore,
  getTravelStyleProfile,
} from "./insights";

const COLORS = {
  // Brand
  primary: "#BF6E4E",
  primaryDark: "#9E5739",
  primarySoft: "#FBEEE6",

  // Text — deep charcoal for max contrast
  ink: "#1F1A17",
  inkSoft: "#574F4A",
  mute: "#8F8884",

  // Surfaces
  bg: "#FFFFFF",
  panel: "#FBF8F3",
  border: "#E2DAD0",
  borderSoft: "#EEE8DF",

  // Semantic — healthy / on-track
  green: "#2F7A5D",
  greenDeep: "#1F5A43",
  greenSoft: "#E2F0E9",

  // Semantic — warning / high-pressure
  amber: "#D49019",
  amberDeep: "#A66C0C",
  amberSoft: "#FAEFD4",

  // Semantic — alert / over-budget
  red: "#B84536",
  redDeep: "#8B3024",
  redSoft: "#F8E2DC",

  // Chart accent palette (distinct, premium, restrained)
  teal: "#2F6F6D",
};

const styles = StyleSheet.create({
  page: {
    backgroundColor: COLORS.bg,
    paddingTop: 30,
    paddingBottom: 40,
    paddingHorizontal: 34,
    fontFamily: "Helvetica",
    color: COLORS.ink,
  },
  pageHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    paddingBottom: 7,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSoft,
  },
  brand: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
    color: COLORS.primary,
    letterSpacing: 1.5,
  },
  pageMeta: {
    fontSize: 9,
    color: COLORS.mute,
  },
  footer: {
    position: "absolute",
    bottom: 16,
    left: 34,
    right: 34,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: COLORS.mute,
  },
  h1: {
    fontFamily: "Helvetica-Bold",
    fontSize: 20,
    color: COLORS.ink,
    marginBottom: 2,
  },
  h2: {
    fontFamily: "Helvetica-Bold",
    fontSize: 15,
    color: COLORS.ink,
    marginBottom: 2,
  },
  h3: {
    fontFamily: "Helvetica-Bold",
    fontSize: 12,
    color: COLORS.ink,
    marginBottom: 4,
  },
  sectionLabel: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    color: COLORS.primary,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 5,
  },
  body: {
    fontSize: 10,
    color: COLORS.ink,
    lineHeight: 1.45,
  },
  muted: {
    fontSize: 9,
    color: COLORS.inkSoft,
    lineHeight: 1.4,
  },
  card: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 11,
    backgroundColor: COLORS.bg,
  },
  cardSoft: {
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    borderRadius: 10,
    padding: 11,
    backgroundColor: COLORS.panel,
  },
  metricLabel: {
    fontSize: 8,
    color: COLORS.mute,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 3,
  },
  metricValue: {
    fontFamily: "Helvetica-Bold",
    fontSize: 16,
    color: COLORS.ink,
  },
  metricValueSmall: {
    fontFamily: "Helvetica-Bold",
    fontSize: 12,
    color: COLORS.ink,
  },
  pill: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    letterSpacing: 0.5,
  },
  row: { flexDirection: "row" },
  divider: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSoft,
    marginVertical: 6,
  },
});

const fmt = (val: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);

function PageHeader({ pageNum, total }: { pageNum: number; total: number }) {
  return (
    <View style={styles.pageHeader} fixed>
      <Text style={styles.brand}>MYTRAVELPAL · TRAVEL BLUEPRINT</Text>
      <Text style={styles.pageMeta}>
        Page {pageNum} of {total}
      </Text>
    </View>
  );
}

function PageFooter({ generatedDate }: { generatedDate: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text>Generated with MyTravelPal</Text>
      <Text>{generatedDate}</Text>
    </View>
  );
}

function Metric({
  label,
  value,
  small,
  accent,
}: {
  label: string;
  value: string;
  small?: boolean;
  accent?: string;
}) {
  return (
    <View>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text
        style={{
          ...(small ? styles.metricValueSmall : styles.metricValue),
          ...(accent ? { color: accent } : {}),
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function ProgressBar({
  pct,
  color = COLORS.primary,
  height = 6,
}: {
  pct: number;
  color?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <View
      style={{
        height,
        backgroundColor: COLORS.borderSoft,
        borderRadius: 999,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${clamped}%`,
          height: "100%",
          backgroundColor: color,
        }}
      />
    </View>
  );
}

function DonutChart({
  segments,
  size = 140,
}: {
  segments: Array<{ value: number; color: string }>;
  size?: number;
}) {
  const total = segments.reduce((acc, s) => acc + s.value, 0) || 1;
  const radius = size / 2;
  const ringWidth = size * 0.18;
  const outerR = radius - 2;
  const innerR = outerR - ringWidth;
  const cx = radius;
  const cy = radius;

  // Filter out zero-value segments so the stroke gaps land in the right places.
  const visible = segments.filter((s) => s.value > 0);

  let cumulative = 0;
  const paths = visible.map((seg, i) => {
    const startAngle = (cumulative / total) * Math.PI * 2 - Math.PI / 2;
    cumulative += seg.value;
    const endAngle = (cumulative / total) * Math.PI * 2 - Math.PI / 2;
    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

    const x1 = cx + outerR * Math.cos(startAngle);
    const y1 = cy + outerR * Math.sin(startAngle);
    const x2 = cx + outerR * Math.cos(endAngle);
    const y2 = cy + outerR * Math.sin(endAngle);
    const x3 = cx + innerR * Math.cos(endAngle);
    const y3 = cy + innerR * Math.sin(endAngle);
    const x4 = cx + innerR * Math.cos(startAngle);
    const y4 = cy + innerR * Math.sin(startAngle);

    const d = [
      `M ${x1} ${y1}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2}`,
      `L ${x3} ${y3}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4} ${y4}`,
      "Z",
    ].join(" ");

    return (
      <Path
        key={i}
        d={d}
        fill={seg.color}
        stroke={COLORS.bg}
        strokeWidth={visible.length > 1 ? 1.5 : 0}
        strokeLinejoin="round"
      />
    );
  });

  return (
    <Svg width={size} height={size}>
      {/* Subtle track ring so empty area still reads as a chart */}
      <Circle
        cx={cx}
        cy={cy}
        r={(outerR + innerR) / 2}
        stroke={COLORS.borderSoft}
        strokeWidth={ringWidth}
        fill="none"
      />
      <G>{paths}</G>
      {/* Inner & outer hairlines for a crisp, modern edge */}
      <Circle cx={cx} cy={cy} r={outerR} stroke={COLORS.border} strokeWidth={0.5} fill="none" />
      <Circle cx={cx} cy={cy} r={innerR} stroke={COLORS.border} strokeWidth={0.5} fill="none" />
    </Svg>
  );
}

function CircularProgress({
  pct,
  size = 90,
  color = COLORS.primary,
  label,
  value,
}: {
  pct: number;
  size?: number;
  color?: string;
  label: string;
  value: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const radius = size / 2 - 8;
  const cx = size / 2;
  const cy = size / 2;

  // Build the progress arc as a Path so we don't need strokeDashoffset.
  const angle = (clamped / 100) * 360;
  const startAngle = -90; // top
  const endAngle = startAngle + angle;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const x1 = cx + radius * Math.cos(rad(startAngle));
  const y1 = cy + radius * Math.sin(rad(startAngle));
  const x2 = cx + radius * Math.cos(rad(endAngle));
  const y2 = cy + radius * Math.sin(rad(endAngle));
  const largeArc = angle > 180 ? 1 : 0;
  const arcPath =
    clamped >= 100
      ? // Full circle: render as two semicircles
        `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius} Z`
      : `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`;

  return (
    <View style={{ alignItems: "center" }}>
      <Svg width={size} height={size}>
        <Circle
          cx={cx}
          cy={cy}
          r={radius}
          stroke={COLORS.borderSoft}
          strokeWidth={10}
          fill="none"
        />
        {clamped > 0 && (
          <Path
            d={arcPath}
            stroke={color}
            strokeWidth={10}
            fill="none"
            strokeLinecap="round"
          />
        )}
      </Svg>
      <Text
        style={{
          fontFamily: "Helvetica-Bold",
          fontSize: 14,
          marginTop: 4,
          color: COLORS.ink,
        }}
      >
        {value}
      </Text>
      <Text style={{ ...styles.muted, marginTop: 1 }}>{label}</Text>
    </View>
  );
}

function Checkbox({ checked }: { checked?: boolean }) {
  return (
    <Svg width={12} height={12}>
      <Rect
        x={0.5}
        y={0.5}
        width={11}
        height={11}
        rx={2}
        ry={2}
        stroke={COLORS.mute}
        strokeWidth={1}
        fill={checked ? COLORS.primary : "white"}
      />
      {checked ? (
        <Path
          d="M 2.5 6.5 L 5 9 L 9.5 3.5"
          stroke="white"
          strokeWidth={1.5}
          fill="none"
        />
      ) : null}
    </Svg>
  );
}

function CheckIcon({ color, size = 10 }: { color: string; size?: number }) {
  // Inline SVG checkmark — works without relying on font glyph support.
  const s = size;
  return (
    <Svg width={s} height={s}>
      <Path
        d={`M ${s * 0.18} ${s * 0.55} L ${s * 0.42} ${s * 0.78} L ${s * 0.85} ${s * 0.25}`}
        stroke={color}
        strokeWidth={1.6}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PAGES
// ─────────────────────────────────────────────────────────────────────────────

function CoverPage({ data, generatedDate }: { data: TripFormData; generatedDate: string }) {
  return (
    <Page size="A4" style={{ ...styles.page, paddingTop: 0, paddingHorizontal: 0 }}>
      {/* Hero — full-bleed gradient with decorative motifs */}
      <View style={{ position: "relative", height: 520 }}>
        {/* Gradient + decorative SVG layer */}
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
          <Svg viewBox="0 0 595 520" style={{ width: "100%", height: "100%" }}>
            <Defs>
              <LinearGradient id="heroGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor={COLORS.primary} />
                <Stop offset="55%" stopColor={COLORS.primaryDark} />
                <Stop offset="100%" stopColor="#0B2540" />
              </LinearGradient>
              <LinearGradient id="fadeBottom" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
              </LinearGradient>
            </Defs>

            {/* Base gradient */}
            <Rect x="0" y="0" width="595" height="520" fill="url(#heroGrad)" />

            {/* Concentric arcs — Apple Wallet feel, anchored bottom-right */}
            <G opacity="0.10">
              <Circle cx="560" cy="520" r="260" stroke="#FFFFFF" strokeWidth="1" fill="none" />
              <Circle cx="560" cy="520" r="200" stroke="#FFFFFF" strokeWidth="1" fill="none" />
              <Circle cx="560" cy="520" r="140" stroke="#FFFFFF" strokeWidth="1" fill="none" />
              <Circle cx="560" cy="520" r="80" stroke="#FFFFFF" strokeWidth="1" fill="none" />
            </G>

            {/* Soft glow orb top-right */}
            <Circle cx="500" cy="60" r="120" fill="#FFFFFF" opacity="0.06" />
            <Circle cx="500" cy="60" r="70" fill="#FFFFFF" opacity="0.05" />

            {/* Dotted world-map texture (sparse) */}
            <G opacity="0.18" fill="#FFFFFF">
              {[
                [60, 360], [80, 372], [100, 366], [120, 380], [140, 372],
                [165, 388], [190, 380], [215, 396], [240, 388], [265, 404],
                [55, 410], [82, 420], [110, 414], [138, 426], [168, 420],
                [200, 432], [232, 426], [262, 440], [50, 460], [78, 470],
                [108, 464], [138, 476], [170, 470], [202, 482],
              ].map(([cx, cy], i) => (
                <Circle key={i} cx={String(cx)} cy={String(cy)} r="1.4" />
              ))}
            </G>

            {/* Flight path arc — top-left to mid-right */}
            <Path
              d="M 50 130 Q 280 60 540 180"
              stroke="#FFFFFF"
              strokeWidth="1"
              strokeDasharray="2 4"
              opacity="0.35"
              fill="none"
            />
            <Circle cx="50" cy="130" r="2.5" fill="#FFFFFF" opacity="0.7" />
            <Circle cx="540" cy="180" r="2.5" fill="#FFFFFF" opacity="0.7" />

            {/* Subtle bottom horizon line */}
            <Rect x="0" y="455" width="595" height="65" fill="url(#fadeBottom)" />
            <Line x1="0" y1="455" x2="595" y2="455" stroke="#FFFFFF" strokeWidth="0.5" strokeOpacity="0.15" />
          </Svg>
        </View>

        {/* Top brand row */}
        <View
          style={{
            position: "absolute",
            top: 40,
            left: 42,
            right: 42,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          {/* Logo lockup — globe + pin */}
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Svg width="28" height="28" viewBox="0 0 48 48">
              <Circle
                cx="20"
                cy="28"
                r="14"
                stroke="#FFFFFF"
                strokeWidth={2.25}
                fill="none"
              />
              <Path
                d="M6 28 H34"
                stroke="#FFFFFF"
                strokeWidth={1.5}
                opacity={0.5}
              />
              <Path
                d="M10.5 22.5c1.5-1.5 4-1 4.5 1.2.4 1.8-.7 3-2.3 3.3-2 .3-3.7-2.5-2.2-4.5z"
                fill="#FFFFFF"
              />
              <Path
                d="M22.5 22c2-1 5 0 5.5 2.2.3 1.6-1 2.5-.4 4 .7 1.8-.4 4-2.5 4.4-2.6.5-4.8-2-4.2-4.4.4-1.5-.4-2.6 0-3.9.2-.9.7-1.8 1.6-2.3z"
                fill="#FFFFFF"
              />
              <Path
                d="M34 3.5c-3.59 0-6.5 2.91-6.5 6.5 0 4.75 6.5 11.5 6.5 11.5s6.5-6.75 6.5-11.5c0-3.59-2.91-6.5-6.5-6.5z"
                fill="#F6F1EB"
              />
              <Circle cx="34" cy="10" r="2.4" fill="#C96B43" />
            </Svg>
            <View style={{ marginLeft: 8 }}>
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 10,
                  color: "white",
                  letterSpacing: 2.5,
                  opacity: 0.95,
                }}
              >
                MYTRAVELPAL
              </Text>
              <Text
                style={{
                  fontFamily: "Helvetica",
                  fontSize: 6.5,
                  color: "white",
                  letterSpacing: 1.4,
                  opacity: 0.7,
                  marginTop: 2,
                }}
              >
                PLAN SMARTER · TRAVEL CONFIDENTLY
              </Text>
            </View>
          </View>

          {/* Passport-stamp badge */}
          <View
            style={{
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.55)",
              borderRadius: 4,
              paddingHorizontal: 9,
              paddingVertical: 5,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Svg width="9" height="9" viewBox="0 0 24 24" style={{ marginRight: 5 }}>
              <Path
                d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
                fill="#FFFFFF"
              />
            </Svg>
            <Text
              style={{
                fontFamily: "Helvetica-Bold",
                fontSize: 8,
                color: "white",
                letterSpacing: 1.2,
              }}
            >
              DEP · {format(data.startDate, "MMM d, yyyy").toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Hero copy block */}
        <View
          style={{
            position: "absolute",
            top: 150,
            left: 42,
            right: 42,
          }}
        >
          <Text
            style={{
              fontFamily: "Helvetica-Bold",
              fontSize: 9,
              color: "white",
              letterSpacing: 3,
              opacity: 0.75,
            }}
          >
            DESTINATION
          </Text>
          <Text
            style={{
              fontFamily: "Helvetica-Bold",
              fontSize:
                data.destination.length > 32
                  ? 28
                  : data.destination.length > 22
                  ? 34
                  : data.destination.length > 16
                  ? 40
                  : 44,
              color: "white",
              marginTop: 10,
              lineHeight: 1.05,
              letterSpacing: -0.5,
              maxLines: 2,
              textOverflow: "ellipsis",
            }}
          >
            {data.destination}
          </Text>

          {/* Accent rule */}
          <View
            style={{
              marginTop: 18,
              width: 48,
              height: 3,
              backgroundColor: "white",
              opacity: 0.85,
              borderRadius: 2,
            }}
          />

          <Text
            style={{
              fontSize: 13,
              color: "white",
              marginTop: 18,
              opacity: 0.92,
              lineHeight: 1.5,
              maxWidth: 420,
              fontFamily: "Helvetica",
            }}
          >
            Your personalized travel budgeting and preparation gameplan.
          </Text>
        </View>

        {/* Bottom hero facts strip */}
        <View
          style={{
            position: "absolute",
            bottom: 32,
            left: 42,
            right: 42,
            flexDirection: "row",
            justifyContent: "space-between",
          }}
        >
          {[
            { label: "DURATION", value: `${data.tripLength} days` },
            {
              label: "TRAVELERS",
              value: `${data.travelers} ${data.travelers === 1 ? "person" : "people"}`,
            },
            { label: "STYLE", value: data.budgetStyle },
          ].map((fact) => (
            <View key={fact.label} style={{ flex: 1 }}>
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 7.5,
                  color: "white",
                  letterSpacing: 1.8,
                  opacity: 0.7,
                }}
              >
                {fact.label}
              </Text>
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 13,
                  color: "white",
                  marginTop: 5,
                }}
              >
                {fact.value}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* Lower section — premium white space */}
      <View style={{ paddingHorizontal: 42, paddingTop: 40, flex: 1 }}>
        <Text style={{ ...styles.sectionLabel, color: COLORS.primary }}>
          What's inside this blueprint
        </Text>
        <Text
          style={{
            fontFamily: "Helvetica-Bold",
            fontSize: 17,
            color: COLORS.ink,
            marginTop: 4,
            letterSpacing: -0.2,
          }}
        >
          Six chapters to take you from dream to departure.
        </Text>

        <View
          style={{
            marginTop: 18,
            flexDirection: "row",
            flexWrap: "wrap",
          }}
        >
          {[
            { n: "01", title: "Trip Snapshot", desc: "Dashboard with savings goals" },
            { n: "02", title: "Expense Breakdown", desc: "Full category analysis & charts" },
            { n: "03", title: "Booking Timeline", desc: "Personalized savings checkpoints" },
            { n: "04", title: "Prep Checklist", desc: "Everything to pack and plan" },
            { n: "05", title: "Daily Spending", desc: "Guide with local money tips" },
            { n: "06", title: "Final Summary", desc: "Your full trip at a glance" },
          ].map((ch) => (
            <View
              key={ch.n}
              style={{
                width: "50%",
                flexDirection: "row",
                paddingRight: 14,
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 14,
                  color: COLORS.primary,
                  marginRight: 10,
                  marginTop: 1,
                  letterSpacing: 0.5,
                }}
              >
                {ch.n}
              </Text>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: "Helvetica-Bold",
                    fontSize: 10.5,
                    color: COLORS.ink,
                  }}
                >
                  {ch.title}
                </Text>
                <Text style={{ ...styles.muted, marginTop: 2 }}>{ch.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Footer line */}
        <View
          style={{
            position: "absolute",
            bottom: 28,
            left: 42,
            right: 42,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSoft,
          }}
        >
          <Text style={{ ...styles.muted, fontSize: 8.5, letterSpacing: 0.4 }}>
            Generated {generatedDate}
          </Text>
          <Text
            style={{
              fontFamily: "Helvetica-Bold",
              fontSize: 8.5,
              color: COLORS.primary,
              letterSpacing: 1.5,
            }}
          >
            MYTRAVELPAL · TRAVEL BLUEPRINT
          </Text>
        </View>
      </View>
    </Page>
  );
}

function SnapshotPage({
  data,
  pageNum,
  total,
  generatedDate,
}: {
  data: TripFormData;
  pageNum: number;
  total: number;
  generatedDate: string;
}) {
  const stats = calculateTripFinances(data);
  const rating = getAffordabilityRating(data);
  const insights = getDashboardInsights(data);
  const readiness = getReadinessScore(data);
  const styleProfile = getTravelStyleProfile(data);
  const remainingBalance = Math.max(0, stats.totalCost - stats.totalPaid);
  const fundedPct =
    stats.totalCost > 0
      ? ((data.amountSaved + stats.totalPaid) / stats.totalCost) * 100
      : 0;

  const readinessColor =
    readiness.level === "on_track"
      ? COLORS.green
      : readiness.level === "getting_there"
        ? COLORS.teal
        : readiness.level === "tight"
          ? COLORS.amber
          : COLORS.red;
  const readinessDeep =
    readiness.level === "on_track"
      ? COLORS.greenDeep
      : readiness.level === "getting_there"
        ? COLORS.teal
        : readiness.level === "tight"
          ? COLORS.amberDeep
          : COLORS.redDeep;
  const readinessSoft =
    readiness.level === "on_track"
      ? COLORS.greenSoft
      : readiness.level === "getting_there"
        ? "#E3EEEE"
        : readiness.level === "tight"
          ? COLORS.amberSoft
          : COLORS.redSoft;

  const ratingColor =
    rating.level === "affordable"
      ? COLORS.green
      : rating.level === "stretch"
        ? COLORS.amber
        : COLORS.red;
  const ratingBg =
    rating.level === "affordable"
      ? COLORS.greenSoft
      : rating.level === "stretch"
        ? COLORS.amberSoft
        : COLORS.redSoft;

  return (
    <Page size="A4" style={styles.page}>
      <PageHeader pageNum={pageNum} total={total} />

      <Text style={styles.sectionLabel}>Page 1 · Trip Snapshot</Text>
      <Text style={styles.h1}>{data.destination} at a glance</Text>
      <Text style={{ ...styles.muted, marginBottom: 12 }}>
        {data.tripLength} days · {data.travelers}{" "}
        {data.travelers === 1 ? "traveler" : "travelers"} ({data.tripType}) ·{" "}
        {data.budgetStyle} style · departs {format(data.startDate, "MMM d, yyyy")}
      </Text>

      {/* Top row: circular progress + key totals */}
      <View style={{ flexDirection: "row", gap: 12, marginBottom: 10 }} wrap={false}>
        <View style={{ ...styles.card, flex: 1.2, alignItems: "center", justifyContent: "center", paddingVertical: 14 }}>
          <CircularProgress
            pct={fundedPct}
            value={`${Math.round(fundedPct)}%`}
            label="Funded"
            color={fundedPct >= 100 ? COLORS.green : COLORS.primary}
          />
        </View>
        <View style={{ flex: 2, gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ ...styles.card, flex: 1 }}>
              <Metric label="Total Trip Cost" value={fmt(stats.totalCost)} />
            </View>
            <View style={{ ...styles.card, flex: 1, backgroundColor: COLORS.greenSoft, borderColor: COLORS.green }}>
              <Metric label="Already Paid" value={fmt(stats.totalPaid)} accent={COLORS.green} />
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ ...styles.card, flex: 1 }}>
              <Metric label="Remaining Balance" value={fmt(remainingBalance)} />
            </View>
            <View style={{ ...styles.card, flex: 1 }}>
              <Metric label="Left to Save" value={fmt(stats.remainingNeeded)} />
            </View>
          </View>
        </View>
      </View>

      {/* Savings goals row */}
      <Text style={styles.h3}>Savings goals</Text>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }} wrap={false}>
        <View style={{ ...styles.cardSoft, flex: 1 }}>
          <Metric label="Monthly" value={`${fmt(stats.monthlySavings)}/mo`} small />
        </View>
        <View style={{ ...styles.cardSoft, flex: 1 }}>
          <Metric label="Weekly" value={`${fmt(stats.weeklySavings)}/wk`} small />
        </View>
        <View style={{ ...styles.cardSoft, flex: 1 }}>
          <Metric label="Daily" value={`${fmt(stats.dailySavings)}/day`} small />
        </View>
        <View style={{ ...styles.cardSoft, flex: 1 }}>
          <Metric
            label="Emergency Buffer"
            value={fmt(stats.bufferAmount)}
            small
          />
        </View>
      </View>

      {/* Trip Readiness Score — premium dashboard card */}
      <View
        wrap={false}
        style={{
          marginBottom: 10,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: readinessColor,
          backgroundColor: COLORS.bg,
          overflow: "hidden",
        }}
      >
        {/* Accent band */}
        <View
          style={{
            backgroundColor: readinessSoft,
            paddingHorizontal: 14,
            paddingVertical: 8,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottomWidth: 1,
            borderBottomColor: readinessColor,
          }}
        >
          <Text
            style={{
              fontFamily: "Helvetica-Bold",
              fontSize: 9,
              color: readinessDeep,
              letterSpacing: 1.5,
            }}
          >
            TRIP READINESS SCORE
          </Text>
          <View
            style={{
              backgroundColor: readinessColor,
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 999,
            }}
          >
            <Text
              style={{
                fontFamily: "Helvetica-Bold",
                fontSize: 8,
                color: "white",
                letterSpacing: 0.8,
              }}
            >
              {readiness.label.toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Body — split: big score left, content right */}
        <View style={{ flexDirection: "row", padding: 14 }}>
          {/* Left: score + ring */}
          <View
            style={{
              width: 110,
              alignItems: "center",
              justifyContent: "center",
              paddingRight: 14,
              borderRightWidth: 1,
              borderRightColor: COLORS.borderSoft,
            }}
          >
            <CircularProgress
              pct={readiness.score}
              value={`${readiness.score}%`}
              label="Readiness"
              color={readinessColor}
              size={92}
            />
          </View>

          {/* Right: blurb + bullets */}
          <View style={{ flex: 1, paddingLeft: 14 }}>
            <Text
              style={{
                ...styles.body,
                fontSize: 10.5,
                color: COLORS.ink,
                lineHeight: 1.5,
              }}
            >
              {readiness.blurb}
            </Text>
            <View style={{ marginTop: 8 }}>
              {readiness.bullets.map((b, i) => (
                <View
                  key={i}
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-start",
                    marginTop: i === 0 ? 0 : 4,
                  }}
                >
                  <View
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: readinessColor,
                      marginTop: 5,
                      marginRight: 7,
                    }}
                  />
                  <Text style={{ ...styles.body, flex: 1, fontSize: 9.5 }}>{b}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* Score breakdown footer */}
        <View
          style={{
            flexDirection: "row",
            backgroundColor: COLORS.panel,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSoft,
            paddingHorizontal: 14,
            paddingVertical: 6,
            justifyContent: "space-between",
          }}
        >
          {[
            { l: "Savings", v: readiness.breakdown.savings, max: 35 },
            { l: "Paid", v: readiness.breakdown.paid, max: 10 },
            { l: "Buffer", v: readiness.breakdown.buffer, max: 15 },
            { l: "Afford.", v: readiness.breakdown.affordability, max: 20 },
            { l: "Timeline", v: readiness.breakdown.timeline, max: 20 },
          ].map((seg) => (
            <View key={seg.l} style={{ alignItems: "center" }}>
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 7.5,
                  color: COLORS.mute,
                  letterSpacing: 0.6,
                }}
              >
                {seg.l.toUpperCase()}
              </Text>
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 9,
                  color: COLORS.ink,
                  marginTop: 1,
                }}
              >
                {Math.round(seg.v)}
                <Text style={{ color: COLORS.mute, fontFamily: "Helvetica" }}>
                  /{seg.max}
                </Text>
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* Affordability card */}
      <View
        wrap={false}
        style={{
          ...styles.card,
          backgroundColor: ratingBg,
          borderColor: ratingColor,
          marginBottom: 10,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <Text style={{ ...styles.h3, color: ratingColor, marginBottom: 0 }}>
            Affordability Rating
          </Text>
          <Text
            style={{
              ...styles.pill,
              backgroundColor: ratingColor,
              color: "white",
            }}
          >
            {rating.label}
          </Text>
        </View>
        <Text style={{ ...styles.body, color: ratingColor }}>{rating.blurb}</Text>
      </View>

      {/* Your Travel Style — small premium personalized card */}
      <View
        wrap={false}
        style={{
          marginBottom: 10,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: COLORS.borderSoft,
          backgroundColor: COLORS.bg,
          overflow: "hidden",
        }}
      >
        {/* Header band */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderBottomColor: COLORS.borderSoft,
            backgroundColor: COLORS.panel,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text
              style={{
                fontFamily: "Helvetica-Bold",
                fontSize: 9,
                color: COLORS.primary,
                letterSpacing: 1.5,
              }}
            >
              YOUR TRAVEL STYLE
            </Text>
            <Text
              style={{
                ...styles.muted,
                fontSize: 8.5,
                marginLeft: 8,
                letterSpacing: 0.4,
              }}
            >
              · personalized for {data.destination}
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Text
              style={{
                fontFamily: "Helvetica-Bold",
                fontSize: 10,
                color: COLORS.ink,
              }}
            >
              {styleProfile.style}
            </Text>
            <Text
              style={{
                ...styles.pill,
                backgroundColor: COLORS.primary,
                color: "white",
              }}
            >
              {styleProfile.tagline}
            </Text>
          </View>
        </View>

        {/* Body */}
        <View style={{ padding: 14 }}>
          <Text
            style={{
              ...styles.body,
              fontSize: 10.5,
              color: COLORS.ink,
              lineHeight: 1.5,
              fontStyle: "italic",
            }}
          >
            "{styleProfile.blurb}"
          </Text>

          {/* Two-column save / splurge */}
          <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
            <View
              style={{
                flex: 1,
                borderLeftWidth: 2,
                borderLeftColor: COLORS.green,
                paddingLeft: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 8,
                  color: COLORS.greenDeep ?? COLORS.green,
                  letterSpacing: 1,
                }}
              >
                SAVE ON
              </Text>
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 10,
                  color: COLORS.ink,
                  marginTop: 2,
                }}
              >
                {styleProfile.saveOn.label}
              </Text>
              <Text style={{ ...styles.body, fontSize: 9, marginTop: 2 }}>
                {styleProfile.saveOn.note}
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                borderLeftWidth: 2,
                borderLeftColor: COLORS.primary,
                paddingLeft: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 8,
                  color: COLORS.primary,
                  letterSpacing: 1,
                }}
              >
                SPLURGE ON
              </Text>
              <Text
                style={{
                  fontFamily: "Helvetica-Bold",
                  fontSize: 10,
                  color: COLORS.ink,
                  marginTop: 2,
                }}
              >
                {styleProfile.splurgeOn.label}
              </Text>
              <Text style={{ ...styles.body, fontSize: 9, marginTop: 2 }}>
                {styleProfile.splurgeOn.note}
              </Text>
            </View>
          </View>

          {/* Recommended behavior */}
          <View
            style={{
              marginTop: 10,
              paddingTop: 8,
              borderTopWidth: 1,
              borderTopColor: COLORS.borderSoft,
              flexDirection: "row",
              alignItems: "flex-start",
            }}
          >
            <Text
              style={{
                fontFamily: "Helvetica-Bold",
                fontSize: 8,
                color: COLORS.mute,
                letterSpacing: 1,
                width: 88,
                marginTop: 1,
              }}
            >
              RECOMMENDED
            </Text>
            <Text style={{ ...styles.body, flex: 1, fontSize: 9.5 }}>
              {styleProfile.behavior}
            </Text>
          </View>
        </View>
      </View>

      {/* Insights */}
      <View style={styles.card} wrap={false}>
        <Text style={styles.h3}>Insights</Text>
        {insights.map((ins, i) => (
          <View
            key={i}
            style={{
              flexDirection: "row",
              gap: 8,
              alignItems: "flex-start",
              marginTop: i === 0 ? 0 : 4,
            }}
          >
            <Text style={{ color: COLORS.primary, fontFamily: "Helvetica-Bold" }}>·</Text>
            <Text style={{ ...styles.body, flex: 1 }}>{ins}</Text>
          </View>
        ))}
      </View>

      <PageFooter generatedDate={generatedDate} />
    </Page>
  );
}

function ExpensePage({
  data,
  pageNum,
  total,
  generatedDate,
}: {
  data: TripFormData;
  pageNum: number;
  total: number;
  generatedDate: string;
}) {
  const stats = calculateTripFinances(data);
  const insights = getExpenseInsights(data);
  const totalBase = stats.baseCost || 1;
  const paidByCategory: Record<string, number> = {
    Flights: data.flightPaid,
    Lodging: data.lodgingPaid,
    Food: data.foodPaid,
    Transportation: data.transportationPaid,
    Activities: data.activitiesPaid,
    "Shopping & Misc": data.shoppingPaid,
  };

  return (
    <Page size="A4" style={styles.page}>
      <PageHeader pageNum={pageNum} total={total} />

      <Text style={styles.sectionLabel}>Page 2 · Expense Breakdown</Text>
      <Text style={styles.h1}>Where every dollar goes</Text>
      <Text style={{ ...styles.muted, marginBottom: 12 }}>
        Calculated from your inputs for {data.travelers}{" "}
        {data.travelers === 1 ? "traveler" : "travelers"} across{" "}
        {data.tripLength} days in {data.destination}.
      </Text>

      {/* Chart + Legend */}
      <View style={{ flexDirection: "row", gap: 16, marginBottom: 12, alignItems: "center" }} wrap={false}>
        <View>
          <DonutChart segments={stats.expenseCategories} size={130} />
        </View>
        <View style={{ flex: 1 }}>
          {stats.expenseCategories.map((cat) => {
            const pct = (cat.value / totalBase) * 100;
            return (
              <View
                key={cat.name}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 2,
                    backgroundColor: cat.color,
                    marginRight: 8,
                  }}
                />
                <Text style={{ ...styles.body, flex: 1 }}>{cat.name}</Text>
                <Text
                  style={{
                    ...styles.body,
                    fontFamily: "Helvetica-Bold",
                    marginRight: 6,
                  }}
                >
                  {fmt(cat.value)}
                </Text>
                <Text style={{ ...styles.muted, width: 32, textAlign: "right" }}>
                  {pct.toFixed(0)}%
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Category table */}
      <Text style={styles.h3}>Category detail</Text>
      <View style={{ ...styles.card, padding: 0, overflow: "hidden" }}>
        {/* Header row */}
        <View
          style={{
            flexDirection: "row",
            backgroundColor: COLORS.panel,
            paddingVertical: 6,
            paddingHorizontal: 12,
            borderBottomWidth: 1,
            borderBottomColor: COLORS.borderSoft,
          }}
        >
          <Text style={{ ...styles.muted, flex: 2.2, fontFamily: "Helvetica-Bold" }}>Category</Text>
          <Text style={{ ...styles.muted, flex: 1.5, textAlign: "right", fontFamily: "Helvetica-Bold" }}>Total</Text>
          {data.travelers > 1 && (
            <Text style={{ ...styles.muted, flex: 1.2, textAlign: "right", fontFamily: "Helvetica-Bold" }}>Per person</Text>
          )}
          <Text style={{ ...styles.muted, flex: 1.2, textAlign: "right", fontFamily: "Helvetica-Bold" }}>Paid</Text>
          <Text style={{ ...styles.muted, flex: 0.8, textAlign: "right", fontFamily: "Helvetica-Bold" }}>%</Text>
        </View>
        {stats.expenseCategories.map((cat, i) => {
          const pct = (cat.value / totalBase) * 100;
          const perPerson = cat.value / Math.max(1, data.travelers);
          const paid = paidByCategory[cat.name] ?? 0;
          const fullyPaid = cat.value > 0 && paid >= cat.value;
          return (
            <View
              key={cat.name}
              wrap={false}
              style={{
                paddingVertical: 7,
                paddingHorizontal: 12,
                borderBottomWidth: i === stats.expenseCategories.length - 1 ? 0 : 1,
                borderBottomColor: COLORS.borderSoft,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flexDirection: "row", flex: 2.2, alignItems: "center" }}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 2,
                      backgroundColor: cat.color,
                      marginRight: 8,
                    }}
                  />
                  <Text style={{ ...styles.body }}>{cat.name}</Text>
                  {fullyPaid && (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        marginLeft: 6,
                        backgroundColor: COLORS.greenSoft,
                        paddingHorizontal: 5,
                        paddingVertical: 1,
                        borderRadius: 4,
                      }}
                    >
                      <CheckIcon color={COLORS.green} size={8} />
                      <Text
                        style={{
                          fontSize: 7,
                          fontFamily: "Helvetica-Bold",
                          color: COLORS.green,
                          marginLeft: 3,
                        }}
                      >
                        BOOKED
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={{ ...styles.body, flex: 1.5, textAlign: "right", fontFamily: "Helvetica-Bold" }}>
                  {fmt(cat.value)}
                </Text>
                {data.travelers > 1 && (
                  <Text style={{ ...styles.body, flex: 1.2, textAlign: "right" }}>
                    {fmt(perPerson)}
                  </Text>
                )}
                <Text
                  style={{
                    ...styles.body,
                    flex: 1.2,
                    textAlign: "right",
                    color: paid > 0 ? COLORS.green : COLORS.mute,
                    fontFamily: paid > 0 ? "Helvetica-Bold" : "Helvetica",
                  }}
                >
                  {paid > 0 ? fmt(paid) : "—"}
                </Text>
                <Text style={{ ...styles.body, flex: 0.8, textAlign: "right" }}>{pct.toFixed(0)}%</Text>
              </View>
              {/* Formula row — shows the exact user inputs that produced this number */}
              <Text
                style={{
                  fontSize: 8,
                  color: COLORS.mute,
                  marginTop: 3,
                  marginLeft: 16,
                }}
              >
                {cat.formula}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Buffer + Total */}
      <View style={{ ...styles.cardSoft, marginTop: 10 }} wrap={false}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
          <Text style={styles.body}>Base total</Text>
          <Text style={{ ...styles.body, fontFamily: "Helvetica-Bold" }}>{fmt(stats.baseCost)}</Text>
        </View>
        {data.emergencyBuffer > 0 && (
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
            <Text style={styles.body}>
              Emergency buffer ({data.emergencyBuffer}%)
            </Text>
            <Text style={styles.body}>+{fmt(stats.bufferAmount)}</Text>
          </View>
        )}
        <View style={styles.divider} />
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ ...styles.body, fontFamily: "Helvetica-Bold" }}>Total trip cost</Text>
          <Text style={{ ...styles.body, fontFamily: "Helvetica-Bold", color: COLORS.primary }}>
            {fmt(stats.totalCost)}
          </Text>
        </View>
      </View>

      {/* Insights */}
      <View style={{ ...styles.card, marginTop: 10 }} wrap={false}>
        <Text style={styles.h3}>Insights</Text>
        {insights.map((ins, i) => (
          <View
            key={i}
            style={{
              flexDirection: "row",
              gap: 8,
              alignItems: "flex-start",
              marginTop: i === 0 ? 0 : 4,
            }}
          >
            <Text style={{ color: COLORS.primary, fontFamily: "Helvetica-Bold" }}>·</Text>
            <Text style={{ ...styles.body, flex: 1 }}>{ins}</Text>
          </View>
        ))}
      </View>

      <PageFooter generatedDate={generatedDate} />
    </Page>
  );
}

function TimelinePage({
  data,
  pageNum,
  total,
  generatedDate,
}: {
  data: TripFormData;
  pageNum: number;
  total: number;
  generatedDate: string;
}) {
  const steps = getTimelineSteps(data);
  return (
    <Page size="A4" style={styles.page}>
      <PageHeader pageNum={pageNum} total={total} />
      <Text style={styles.sectionLabel}>Page 3 · Booking & Savings Timeline</Text>
      <Text style={styles.h1}>Your path to {data.destination}</Text>
      <Text style={{ ...styles.muted, marginBottom: 12 }}>
        Personalized deadlines and savings checkpoints based on your{" "}
        {format(data.startDate, "MMM d, yyyy")} departure.
      </Text>

      <View style={{ paddingLeft: 4 }}>
        {steps.map((step, i) => {
          const isLast = i === steps.length - 1;
          const isDone = step.status === "done";
          return (
            <View key={i} style={{ flexDirection: "row", gap: 12 }} wrap={false}>
              {/* Timeline rail */}
              <View style={{ width: 16, alignItems: "center" }}>
                <View
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    backgroundColor: isDone ? COLORS.green : "white",
                    borderWidth: 2,
                    borderColor: isDone ? COLORS.green : COLORS.primary,
                    marginTop: 2,
                  }}
                />
                {!isLast && (
                  <View
                    style={{
                      flex: 1,
                      width: 2,
                      backgroundColor: COLORS.borderSoft,
                      marginTop: 2,
                    }}
                  />
                )}
              </View>

              {/* Content */}
              <View
                style={{
                  flex: 1,
                  paddingBottom: isLast ? 0 : 10,
                  marginTop: -2,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                    <Text
                      style={{
                        fontFamily: "Helvetica-Bold",
                        fontSize: 11,
                        color: isDone ? COLORS.green : COLORS.ink,
                      }}
                    >
                      {step.label}
                    </Text>
                    {isDone && (
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          marginLeft: 6,
                          backgroundColor: COLORS.greenSoft,
                          paddingHorizontal: 5,
                          paddingVertical: 1,
                          borderRadius: 4,
                        }}
                      >
                        <CheckIcon color={COLORS.green} size={8} />
                        <Text
                          style={{
                            fontSize: 7,
                            fontFamily: "Helvetica-Bold",
                            color: COLORS.green,
                            marginLeft: 3,
                          }}
                        >
                          BOOKED
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.muted}>
                    {step.date ? format(step.date, "MMM d, yyyy") : ""}
                  </Text>
                </View>
                <Text style={{ ...styles.muted, marginTop: 2 }}>{step.detail}</Text>
              </View>
            </View>
          );
        })}
      </View>

      <PageFooter generatedDate={generatedDate} />
    </Page>
  );
}

function ChecklistPage({
  data,
  pageNum,
  total,
  generatedDate,
}: {
  data: TripFormData;
  pageNum: number;
  total: number;
  generatedDate: string;
}) {
  const sections = generatePrepChecklist(data);
  // Split sections into two columns for layout balance
  const mid = Math.ceil(sections.length / 2);
  const colA = sections.slice(0, mid);
  const colB = sections.slice(mid);

  const renderSection = (section: { title: string; items: string[] }) => (
    <View key={section.title} style={{ ...styles.card, marginBottom: 8 }} wrap={false}>
      <Text style={styles.h3}>{section.title}</Text>
      {section.items.map((item, i) => (
        <View
          key={i}
          style={{
            flexDirection: "row",
            gap: 8,
            alignItems: "flex-start",
            marginTop: i === 0 ? 2 : 4,
          }}
        >
          <View style={{ marginTop: 1 }}>
            <Checkbox />
          </View>
          <Text style={{ ...styles.body, flex: 1, fontSize: 9.5 }}>{item}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <Page size="A4" style={styles.page}>
      <PageHeader pageNum={pageNum} total={total} />
      <Text style={styles.sectionLabel}>Page 4 · Preparation Checklist</Text>
      <Text style={styles.h1}>Everything you need to pack & plan</Text>
      <Text style={{ ...styles.muted, marginBottom: 10 }}>
        Tailored for {data.travelers}{" "}
        {data.travelers === 1 ? "traveler" : "travelers"} on a{" "}
        {data.tripLength}-day {data.tripType.toLowerCase()} trip to{" "}
        {data.destination} departing {format(data.startDate, "MMM d, yyyy")}.
      </Text>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>{colA.map(renderSection)}</View>
        <View style={{ flex: 1 }}>{colB.map(renderSection)}</View>
      </View>

      <PageFooter generatedDate={generatedDate} />
    </Page>
  );
}

function DailyGuidePage({
  data,
  pageNum,
  total,
  generatedDate,
}: {
  data: TripFormData;
  pageNum: number;
  total: number;
  generatedDate: string;
}) {
  const guide = getDailySpendingGuide(data);
  const stats = calculateTripFinances(data);

  const categories = [
    { name: "Food", value: guide.perDay.food, color: "#C9943A" },
    { name: "Transportation", value: guide.perDay.transport, color: "#8C6A8C" },
    { name: "Activities", value: guide.perDay.activities, color: "#4A8070" },
    { name: "Shopping & Misc", value: guide.perDay.shopping, color: "#A06050" },
  ].filter((c) => c.value > 0);

  return (
    <Page size="A4" style={styles.page}>
      <PageHeader pageNum={pageNum} total={total} />
      <Text style={styles.sectionLabel}>Page 5 · Daily Spending Guide</Text>
      <Text style={styles.h1}>How much to spend each day in {data.destination}</Text>
      <Text style={{ ...styles.muted, marginBottom: 12 }}>
        Daily targets for {data.travelers}{" "}
        {data.travelers === 1 ? "traveler" : "travelers"} across your{" "}
        {data.tripLength}-day trip, derived from your category budgets.
      </Text>

      {/* Totals row */}
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }} wrap={false}>
        <View style={{ ...styles.card, flex: 1.2, backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }}>
          <Text style={{ ...styles.metricLabel, color: COLORS.primaryDark }}>
            Total per day
          </Text>
          <Text style={{ ...styles.metricValue, color: COLORS.primaryDark }}>
            {fmt(guide.perDay.total)}
          </Text>
          <Text style={{ ...styles.muted, marginTop: 2 }}>
            Across all flexible categories
          </Text>
        </View>
        <View style={{ ...styles.card, flex: 1 }}>
          <Metric
            label="Per person/day"
            value={fmt(stats.dailyAllowancePerPerson)}
            small
          />
          <Text style={{ ...styles.muted, marginTop: 6 }}>
            For {data.travelers} {data.travelers === 1 ? "traveler" : "travelers"}
          </Text>
        </View>
        <View style={{ ...styles.card, flex: 1 }}>
          <Metric
            label="Trip length"
            value={`${data.tripLength} days`}
            small
          />
          <Text style={{ ...styles.muted, marginTop: 6 }}>
            Departure {format(data.startDate, "MMM d")}
          </Text>
        </View>
      </View>

      {/* Per-category breakdown */}
      <Text style={styles.h3}>By category</Text>
      <View style={{ ...styles.card, marginBottom: 10 }} wrap={false}>
        {categories.map((cat, i) => {
          const pct = guide.perDay.total > 0 ? (cat.value / guide.perDay.total) * 100 : 0;
          return (
            <View key={cat.name} style={{ marginTop: i === 0 ? 0 : 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                <Text style={{ ...styles.body, fontFamily: "Helvetica-Bold" }}>{cat.name}</Text>
                <Text style={styles.body}>
                  {fmt(cat.value)}<Text style={styles.muted}>/day</Text>
                </Text>
              </View>
              <ProgressBar pct={pct} color={cat.color} />
            </View>
          );
        })}
      </View>

      {/* Tips */}
      <View style={styles.card} wrap={false}>
        <Text style={styles.h3}>Money-saving tips</Text>
        {guide.tips.map((tip, i) => (
          <View
            key={i}
            style={{
              flexDirection: "row",
              gap: 8,
              alignItems: "flex-start",
              marginTop: i === 0 ? 0 : 4,
            }}
          >
            <Text style={{ color: COLORS.primary, fontFamily: "Helvetica-Bold" }}>·</Text>
            <Text style={{ ...styles.body, flex: 1 }}>{tip}</Text>
          </View>
        ))}
      </View>

      <PageFooter generatedDate={generatedDate} />
    </Page>
  );
}

function FinalPage({
  data,
  pageNum,
  total,
  generatedDate,
}: {
  data: TripFormData;
  pageNum: number;
  total: number;
  generatedDate: string;
}) {
  const summary = getFinalSummary(data);
  const stats = calculateTripFinances(data);

  return (
    <Page size="A4" style={styles.page}>
      <PageHeader pageNum={pageNum} total={total} />
      <Text style={styles.sectionLabel}>Page 6 · Final Summary</Text>
      <Text style={styles.h1}>You've got this.</Text>
      <Text style={{ ...styles.muted, marginBottom: 12 }}>
        Your full Travel Blueprint at a glance.
      </Text>

      {/* Summary hero */}
      <View
        wrap={false}
        style={{
          ...styles.card,
          backgroundColor: COLORS.primarySoft,
          borderColor: COLORS.primary,
          padding: 14,
          marginBottom: 10,
        }}
      >
        <Text style={{ ...styles.body, fontSize: 11, lineHeight: 1.5, color: COLORS.primaryDark }}>
          {summary}
        </Text>
      </View>

      {/* Quick reminders */}
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }} wrap={false}>
        <View style={{ ...styles.card, flex: 1 }}>
          <Text style={styles.h3}>Final checklist reminder</Text>
          <Text style={styles.muted}>
            Review your personalized prep checklist one week before departure. Print it and tick items off as you go.
          </Text>
        </View>
        <View style={{ ...styles.card, flex: 1 }}>
          <Text style={styles.h3}>Emergency fund</Text>
          <Text style={styles.muted}>
            Your {data.emergencyBuffer}% buffer of {fmt(stats.bufferAmount)} covers unexpected costs. Keep it untouched until you actually need it.
          </Text>
        </View>
      </View>

      {/* Numbers recap */}
      <Text style={styles.h3}>Trip numbers</Text>
      <View style={{ ...styles.card, marginBottom: 10 }} wrap={false}>
        {[
          ["Destination", data.destination],
          ["Departure", format(data.startDate, "MMMM d, yyyy")],
          ["Length", `${data.tripLength} days`],
          ["Travelers", `${data.travelers} ${data.travelers === 1 ? "traveler" : "travelers"}`],
          ["Travel style", data.budgetStyle],
          ["Total trip cost", fmt(stats.totalCost)],
          ["Already paid", fmt(stats.totalPaid)],
          ["Already saved", fmt(data.amountSaved)],
          ["Left to save", fmt(stats.remainingNeeded)],
          ["Monthly savings target", `${fmt(stats.monthlySavings)}/mo`],
        ].map(([label, value], i) => (
          <View
            key={label}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              paddingVertical: 4,
              borderBottomWidth: i === 9 ? 0 : 1,
              borderBottomColor: COLORS.borderSoft,
            }}
          >
            <Text style={styles.muted}>{label}</Text>
            <Text style={{ ...styles.body, fontFamily: "Helvetica-Bold" }}>{value}</Text>
          </View>
        ))}
      </View>

      {/* Closing */}
      <View
        wrap={false}
        style={{
          ...styles.cardSoft,
          alignItems: "center",
          paddingVertical: 14,
          marginBottom: 10,
        }}
      >
        <Text
          style={{
            fontFamily: "Helvetica-Bold",
            fontSize: 14,
            color: COLORS.primary,
            marginBottom: 4,
          }}
        >
          Have an incredible trip.
        </Text>
        <Text style={{ ...styles.muted, textAlign: "center", maxWidth: 380 }}>
          You've done the planning work — now go enjoy the experience you've built toward.
        </Text>
      </View>

      {/* Subtle premium teaser */}
      <View
        wrap={false}
        style={{
          borderTopWidth: 1,
          borderTopColor: COLORS.borderSoft,
          paddingTop: 10,
          marginTop: 2,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 6,
          }}
        >
          <Text
            style={{
              fontFamily: "Helvetica-Bold",
              fontSize: 11,
              color: COLORS.ink,
            }}
          >
            Want a smarter version of this plan?
          </Text>
          <Text
            style={{
              fontFamily: "Helvetica-Bold",
              fontSize: 7.5,
              color: COLORS.primary,
              letterSpacing: 1.4,
            }}
          >
            MYTRAVELPAL · PREMIUM
          </Text>
        </View>
        <Text
          style={{
            ...styles.muted,
            fontSize: 9,
            lineHeight: 1.5,
            marginBottom: 8,
            maxWidth: 460,
          }}
        >
          This blueprint is yours to keep. When you're ready for more — across this trip and every one after — premium turns a single document into a living planning system.
        </Text>

        {/* Two-column feature list — restrained, no CTAs, no urgency */}
        <View style={{ flexDirection: "row", gap: 16 }}>
          {[
            [
              "Unlimited blueprint exports",
              "Live spending tracker",
              "Editable packing lists",
              "Itinerary builder",
            ],
            [
              "Saved trips library",
              "Shared couple & group planning",
              "Destination-specific recommendations",
              "",
            ],
          ].map((col, ci) => (
            <View key={ci} style={{ flex: 1 }}>
              {col
                .filter((f) => f)
                .map((f, i) => (
                  <View
                    key={f}
                    style={{
                      flexDirection: "row",
                      alignItems: "flex-start",
                      marginTop: i === 0 ? 0 : 4,
                    }}
                  >
                    <View
                      style={{
                        width: 3,
                        height: 3,
                        borderRadius: 1.5,
                        backgroundColor: COLORS.primary,
                        marginTop: 5,
                        marginRight: 7,
                      }}
                    />
                    <Text style={{ ...styles.body, fontSize: 9, flex: 1 }}>
                      {f}
                    </Text>
                  </View>
                ))}
            </View>
          ))}
        </View>

        <Text
          style={{
            ...styles.muted,
            fontSize: 8.5,
            marginTop: 10,
            fontStyle: "italic",
            textAlign: "center",
          }}
        >
          Learn more at mytravelpal.app — no pressure, it'll be there when you're ready.
        </Text>
      </View>

      <PageFooter generatedDate={generatedDate} />
    </Page>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENT
// ─────────────────────────────────────────────────────────────────────────────

export function TravelBlueprintPDF({ data }: { data: TripFormData }) {
  const generatedDate = format(new Date(), "MMMM d, yyyy");
  // 7 pages total: cover + 6 content
  const TOTAL = 7;
  return (
    <Document
      title={`MyTravelPal — ${data.destination}`}
      author="MyTravelPal"
      subject="Personalized Travel Blueprint"
    >
      <CoverPage data={data} generatedDate={generatedDate} />
      <SnapshotPage data={data} pageNum={2} total={TOTAL} generatedDate={generatedDate} />
      <ExpensePage data={data} pageNum={3} total={TOTAL} generatedDate={generatedDate} />
      <TimelinePage data={data} pageNum={4} total={TOTAL} generatedDate={generatedDate} />
      <ChecklistPage data={data} pageNum={5} total={TOTAL} generatedDate={generatedDate} />
      <DailyGuidePage data={data} pageNum={6} total={TOTAL} generatedDate={generatedDate} />
      <FinalPage data={data} pageNum={7} total={TOTAL} generatedDate={generatedDate} />
    </Document>
  );
}
