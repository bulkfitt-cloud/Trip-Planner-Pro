import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Lock, Sparkles, Check, X } from "lucide-react";

const LOCKED_FEATURES = [
  {
    label: "Save multiple trips",
    description: "Keep all your plans in one place and switch between them anytime.",
  },
  {
    label: "Export a polished PDF",
    description: "Share a beautifully formatted trip report with your travel group.",
  },
  {
    label: "Destination-specific budget guides",
    description: "Real cost benchmarks for 50+ popular destinations worldwide.",
  },
  {
    label: "Packing list builder",
    description: "Smart lists tailored to your destination, trip length, and season.",
  },
  {
    label: "Group trip cost splitter",
    description: "Divide shared costs fairly — great for friends and family trips.",
  },
  {
    label: "Cheapest month estimator",
    description: "Find the lowest-cost window to travel to your destination.",
  },
];

export function PremiumTeaser() {
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [showModal, setShowModal] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  }

  return (
    <>
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="print:hidden relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 via-card to-primary/10 shadow-sm"
      >
        {/* Subtle decorative blobs */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-primary/8 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-12 -left-12 w-40 h-40 rounded-full bg-primary/6 blur-2xl"
        />

        <div className="relative px-6 py-8 sm:px-8 sm:py-10">
          {/* Header */}
          <div className="flex items-start gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-0.5">
                Coming soon
              </p>
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-foreground leading-snug">
                Want the full MyTravelPal experience?
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                We're building a premium version with everything serious trip planners need.
              </p>
            </div>
          </div>

          {/* Feature grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
            {LOCKED_FEATURES.map((feature) => (
              <div
                key={feature.label}
                className="flex items-start gap-3 p-3.5 rounded-xl bg-card/80 border border-border/60 backdrop-blur-sm"
              >
                <div className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center shrink-0 mt-0.5">
                  <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground leading-snug">
                    {feature.label}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* CTA */}
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <button
              onClick={() => setShowModal(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-semibold px-7 py-3 rounded-xl shadow-md hover:bg-primary/90 active:scale-95 transition-all duration-150 text-sm"
            >
              <Sparkles className="w-4 h-4" />
              Join the Early Access List
            </button>
            <p className="text-xs text-muted-foreground text-center sm:text-left">
              Free to join &middot; No credit card &middot; Be the first to know
            </p>
          </div>
        </div>
      </motion.section>

      {/* Email capture modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowModal(false);
            }}
          >
            <motion.div
              className="relative w-full max-w-md bg-card rounded-2xl shadow-2xl border border-border p-6 sm:p-8"
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 16 }}
              transition={{ duration: 0.22 }}
            >
              <button
                onClick={() => setShowModal(false)}
                className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>

              {!submitted ? (
                <>
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
                    <Sparkles className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="text-xl font-serif font-bold text-foreground mb-1">
                    Get early access
                  </h3>
                  <p className="text-sm text-muted-foreground mb-5">
                    Drop your email and we'll let you know the moment MyTravelPal Premium is ready.
                  </p>
                  <form onSubmit={handleSubmit} className="space-y-3">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-4 py-3 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition"
                    />
                    <button
                      type="submit"
                      className="w-full bg-primary text-primary-foreground font-semibold py-3 rounded-xl hover:bg-primary/90 active:scale-95 transition-all duration-150 text-sm"
                    >
                      Notify me
                    </button>
                  </form>
                  <p className="text-xs text-muted-foreground text-center mt-3">
                    No spam, ever. Unsubscribe anytime.
                  </p>
                </>
              ) : (
                <div className="text-center py-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
                    <Check className="w-7 h-7 text-emerald-600" />
                  </div>
                  <h3 className="text-lg font-serif font-bold text-foreground mb-1">
                    You're on the list!
                  </h3>
                  <p className="text-sm text-muted-foreground mb-5">
                    We'll email you at <span className="font-medium text-foreground">{email}</span> when early access opens.
                  </p>
                  <button
                    onClick={() => setShowModal(false)}
                    className="text-sm font-medium text-primary hover:text-primary/80 transition-colors"
                  >
                    Close
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
