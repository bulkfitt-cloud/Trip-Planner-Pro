import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { AnimatePresence } from "framer-motion";
import { UpgradeModal, type UpgradeTrigger } from "@/components/UpgradeModal";

type UpgradeContextValue = {
  open: (trigger: UpgradeTrigger) => void;
  close: () => void;
};

const UpgradeContext = createContext<UpgradeContextValue | null>(null);

export function UpgradeModalProvider({ children }: { children: ReactNode }) {
  const [trigger, setTrigger] = useState<UpgradeTrigger | null>(null);

  const open = useCallback((t: UpgradeTrigger) => setTrigger(t), []);
  const close = useCallback(() => setTrigger(null), []);

  return (
    <UpgradeContext.Provider value={{ open, close }}>
      {children}
      <AnimatePresence>
        {trigger && <UpgradeModal trigger={trigger} onClose={close} />}
      </AnimatePresence>
    </UpgradeContext.Provider>
  );
}

export function useUpgradeModal(): UpgradeContextValue {
  const ctx = useContext(UpgradeContext);
  if (!ctx) {
    // Safe no-op fallback so consumers don't crash if provider isn't mounted.
    return { open: () => {}, close: () => {} };
  }
  return ctx;
}
