// Shared open/closed state for every collapsible dashboard section.
// Provides a single source of truth so the sticky SectionNav, "Expand all"
// / "Collapse all" controls, and individual Section components all stay in
// sync. Open/closed state is persisted to localStorage so it survives
// reloads but defaults still kick in for new sections the user hasn't seen.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type SectionState = { title: string; open: boolean };

type Ctx = {
  /** Map of section id → state. */
  sections: Record<string, SectionState>;
  /** Registration order — drives the SectionNav chip order. */
  order: string[];
  register: (id: string, title: string, defaultOpen: boolean) => void;
  unregister: (id: string) => void;
  setOpen: (id: string, open: boolean) => void;
  openAll: () => void;
  closeAll: () => void;
};

/**
 * When true, every <Section> renders as a static, fully-expanded card and
 * skips registering with the provider. Used for the hidden print copy of the
 * Dashboard so the print output always contains every section.
 */
export const SectionPrintModeContext = createContext(false);

export function SectionPrintMode({ children }: { children: ReactNode }) {
  return (
    <SectionPrintModeContext.Provider value={true}>
      {children}
    </SectionPrintModeContext.Provider>
  );
}

const SectionsContext = createContext<Ctx | null>(null);
const STORAGE_KEY = "mtp.sectionsOpen";

export function SectionsProvider({ children }: { children: ReactNode }) {
  const [sections, setSections] = useState<Record<string, SectionState>>({});
  const [order, setOrder] = useState<string[]>([]);
  // Persisted open/closed map — hydrated once on mount and read during
  // register() to seed each section's initial state.
  const persistedRef = useRef<Record<string, boolean>>({});
  const hydratedRef = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object") {
          persistedRef.current = parsed as Record<string, boolean>;
        }
      }
    } catch {
      // Ignore — storage may be unavailable.
    }
    hydratedRef.current = true;
    // After hydration, re-seed any sections that registered before storage
    // was read so they pick up the user's persisted preferences.
    setSections((prev) => {
      const next: Record<string, SectionState> = { ...prev };
      let changed = false;
      for (const id of Object.keys(next)) {
        const persisted = persistedRef.current[id];
        if (persisted !== undefined && persisted !== next[id].open) {
          next[id] = { ...next[id], open: persisted };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const persist = useCallback((next: Record<string, SectionState>) => {
    try {
      const map: Record<string, boolean> = {};
      for (const k of Object.keys(next)) map[k] = next[k].open;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }, []);

  const unregister = useCallback((id: string) => {
    setSections((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setOrder((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev));
  }, []);

  const register = useCallback(
    (id: string, title: string, defaultOpen: boolean) => {
      setSections((prev) => {
        if (prev[id]) {
          // Already registered — just refresh the title (it may change with
          // i18n/state) without disturbing the open flag.
          if (prev[id].title === title) return prev;
          return { ...prev, [id]: { ...prev[id], title } };
        }
        const open = persistedRef.current[id] ?? defaultOpen;
        return { ...prev, [id]: { title, open } };
      });
      setOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
    },
    [],
  );

  const setOpen = useCallback(
    (id: string, open: boolean) => {
      setSections((prev) => {
        if (!prev[id] || prev[id].open === open) return prev;
        const next = { ...prev, [id]: { ...prev[id], open } };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const openAll = useCallback(() => {
    setSections((prev) => {
      const next: Record<string, SectionState> = {};
      for (const k of Object.keys(prev)) next[k] = { ...prev[k], open: true };
      persist(next);
      return next;
    });
  }, [persist]);

  const closeAll = useCallback(() => {
    setSections((prev) => {
      const next: Record<string, SectionState> = {};
      for (const k of Object.keys(prev)) next[k] = { ...prev[k], open: false };
      persist(next);
      return next;
    });
  }, [persist]);

  const value = useMemo<Ctx>(
    () => ({ sections, order, register, unregister, setOpen, openAll, closeAll }),
    [sections, order, register, unregister, setOpen, openAll, closeAll],
  );

  return (
    <SectionsContext.Provider value={value}>
      {children}
    </SectionsContext.Provider>
  );
}

export function useSections(): Ctx {
  const ctx = useContext(SectionsContext);
  if (!ctx) {
    throw new Error("useSections must be used inside <SectionsProvider>");
  }
  return ctx;
}

/**
 * Register a section with the provider and return its open/toggle state.
 * Safe to call from any component; idempotent across renders.
 */
export function useSection(
  id: string,
  title: string,
  defaultOpen: boolean,
): { open: boolean; toggle: () => void; setOpen: (open: boolean) => void } {
  const { sections, register, unregister, setOpen } = useSections();
  useEffect(() => {
    register(id, title, defaultOpen);
    return () => unregister(id);
    // We intentionally only re-register if id/title changes — defaultOpen is
    // only consulted on first registration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, title]);
  const state = sections[id];
  const open = state?.open ?? defaultOpen;
  return {
    open,
    toggle: () => setOpen(id, !open),
    setOpen: (o: boolean) => setOpen(id, o),
  };
}

/** Smooth-scroll the section's card into view (used by SectionNav chips). */
export function scrollToSection(id: string) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(`section-${id}`);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}
