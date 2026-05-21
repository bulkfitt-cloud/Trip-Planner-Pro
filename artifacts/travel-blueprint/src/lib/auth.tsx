import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { useLocation } from "wouter";

export type AuthUser = {
  id: string;
  emailAddresses: Array<{ emailAddress: string }>;
} | null;

export interface AuthState {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: AuthUser;
  signOut: (opts?: { redirectUrl?: string }) => Promise<void>;
}

interface AuthContextValue extends AuthState {
  requestClerk: () => void;
  isClerkReady: boolean;
}

const SESSION_HINT_KEY = "tb-had-session";

const stubAuth: AuthState = {
  isLoaded: true,
  isSignedIn: false,
  user: null,
  signOut: async () => {},
};

const AuthContext = createContext<AuthContextValue>({
  ...stubAuth,
  requestClerk: () => {},
  isClerkReady: false,
});

export function useAuthState() {
  return useContext(AuthContext);
}

export function markSessionHint(active: boolean) {
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, "1");
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // ignore — private mode, etc.
  }
}

function detectInitialNeed(): boolean {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname;
  if (path.includes("/sign-in") || path.includes("/sign-up")) return true;
  try {
    if (localStorage.getItem(SESSION_HINT_KEY) === "1") return true;
  } catch {
    // ignore
  }
  return false;
}

type BridgeProps = {
  onAuthStateChange: (state: AuthState) => void;
  children: ReactNode;
};

export function DeferredAuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>(stubAuth);
  const [Bridge, setBridge] = useState<ComponentType<BridgeProps> | null>(null);
  const loadingRef = useRef(false);
  const [location] = useLocation();

  const requestClerk = useCallback(() => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setAuthState((s) => ({ ...s, isLoaded: false }));
    import("@/components/ClerkBridgeProvider")
      .then((mod) => {
        setBridge(() => mod.default);
      })
      .catch((err) => {
        console.error("Failed to load Clerk bridge", err);
        loadingRef.current = false;
        // Restore stub so the UI doesn't hang in a loading state forever.
        setAuthState(stubAuth);
      });
  }, []);

  useEffect(() => {
    if (detectInitialNeed()) requestClerk();
  }, [requestClerk]);

  useEffect(() => {
    if (location.includes("/sign-in") || location.includes("/sign-up")) {
      requestClerk();
    }
  }, [location, requestClerk]);

  const contextValue = useMemo<AuthContextValue>(
    () => ({ ...authState, requestClerk, isClerkReady: !!Bridge && authState.isLoaded }),
    [authState, requestClerk, Bridge],
  );

  if (Bridge) {
    return (
      <AuthContext.Provider value={contextValue}>
        <Bridge onAuthStateChange={setAuthState}>{children}</Bridge>
      </AuthContext.Provider>
    );
  }

  return (
    <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  );
}

/**
 * Renders children only once Clerk has fully loaded and reported isLoaded.
 * Use this around routes/components that statically import @clerk/react UI
 * components (e.g. <SignIn>, <SignUp>) so they never render before
 * ClerkProvider is mounted in the tree.
 */
export function RequireClerk({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback: ReactNode;
}) {
  const { isClerkReady, requestClerk } = useAuthState();

  useEffect(() => {
    if (!isClerkReady) requestClerk();
  }, [isClerkReady, requestClerk]);

  if (!isClerkReady) return <>{fallback}</>;
  return <>{children}</>;
}
