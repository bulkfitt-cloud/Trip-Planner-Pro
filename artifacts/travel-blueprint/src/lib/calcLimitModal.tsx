import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence } from "framer-motion";
import { CalcLimitModal, type CalcLimitLevel } from "@/components/CalcLimitModal";

type CalcLimitContextValue = {
  open: (level: CalcLimitLevel) => void;
  close: () => void;
};

const CalcLimitContext = createContext<CalcLimitContextValue | null>(null);

export function CalcLimitModalProvider({ children }: { children: ReactNode }) {
  const [level, setLevel] = useState<CalcLimitLevel | null>(null);

  const open = useCallback((l: CalcLimitLevel) => setLevel(l), []);
  const close = useCallback(() => setLevel(null), []);

  return (
    <CalcLimitContext.Provider value={{ open, close }}>
      {children}
      <AnimatePresence>
        {level && <CalcLimitModal level={level} onClose={close} />}
      </AnimatePresence>
    </CalcLimitContext.Provider>
  );
}

export function useCalcLimitModal(): CalcLimitContextValue {
  const ctx = useContext(CalcLimitContext);
  if (!ctx) {
    // Safe no-op fallback so consumers don't crash if provider isn't mounted.
    return { open: () => {}, close: () => {} };
  }
  return ctx;
}
