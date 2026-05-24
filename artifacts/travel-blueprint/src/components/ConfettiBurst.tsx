import { AnimatePresence, motion } from "framer-motion";
import { useMemo } from "react";

// A deliberately understated celebration: ~16 small dots radiating from the
// center, fading within ~1.1s. Sized for a card overlay; the parent should
// be positioned (relative) and the burst will absolutely cover it.
const PARTICLE_COUNT = 18;
const COLORS = [
  "var(--primary)",
  "#10b981", // emerald
  "#0ea5e9", // sky
  "#f59e0b", // amber
  "#a78bfa", // violet
];

type Particle = {
  dx: number;
  dy: number;
  size: number;
  rotate: number;
  color: string;
  duration: number;
  delay: number;
};

function makeParticles(seed: number): Particle[] {
  // Deterministic-ish layout from a seed so React keys are stable across
  // animation frames within one burst.
  const out: Particle[] = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const angle = (i / PARTICLE_COUNT) * Math.PI * 2 + (seed % 7) * 0.05;
    const dist = 60 + ((seed * (i + 3)) % 50);
    out.push({
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist - 18, // slight upward bias
      size: 4 + ((seed + i) % 4),
      rotate: ((seed + i) * 37) % 360,
      color: COLORS[i % COLORS.length],
      duration: 0.95 + (((seed + i) % 30) / 100),
      delay: ((i % 4) * 0.02),
    });
  }
  return out;
}

type Props = {
  /** Mount key — changing this re-fires the burst. */
  burstKey: number | string | null;
};

export function ConfettiBurst({ burstKey }: Props) {
  // Recompute particles for each burst — gives variation between fires.
  const seed = useMemo(() => {
    if (burstKey == null) return 0;
    return typeof burstKey === "number"
      ? burstKey
      : Array.from(String(burstKey)).reduce((s, c) => s + c.charCodeAt(0), 0);
  }, [burstKey]);
  const particles = useMemo(() => makeParticles(seed), [seed]);

  return (
    <AnimatePresence>
      {burstKey != null && (
        <motion.div
          key={String(burstKey)}
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-visible"
          aria-hidden
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.3 } }}
        >
          <div className="relative w-0 h-0">
            {particles.map((p, i) => (
              <motion.span
                key={i}
                className="absolute block rounded-[2px]"
                style={{
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.color,
                  left: 0,
                  top: 0,
                }}
                initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
                animate={{
                  x: p.dx,
                  y: p.dy,
                  scale: 1,
                  opacity: 0,
                  rotate: p.rotate,
                }}
                transition={{
                  duration: p.duration,
                  delay: p.delay,
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
