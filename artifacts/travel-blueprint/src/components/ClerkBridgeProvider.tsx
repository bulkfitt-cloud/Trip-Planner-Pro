import { useEffect, useRef, type ReactNode } from "react";
import {
  ClerkProvider,
  useClerk,
  useUser,
} from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { markSessionHint, type AuthState } from "@/lib/auth";

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");
}

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#BF6E4E",
    colorForeground: "#332D2A",
    colorMutedForeground: "#6B6460",
    colorDanger: "#CC2200",
    colorBackground: "#F7F3EB",
    colorInput: "#D4CCC0",
    colorInputForeground: "#332D2A",
    colorNeutral: "#DBD4CB",
    fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox:
      "bg-[#F7F3EB] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-lg border border-[#DBD4CB]",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[#332D2A]",
    headerSubtitle: "text-[#6B6460]",
    socialButtonsBlockButtonText: "text-[#332D2A]",
    formFieldLabel: "text-[#332D2A]",
    footerActionLink: "text-[#BF6E4E]",
    footerActionText: "text-[#6B6460]",
    dividerText: "text-[#6B6460]",
    identityPreviewEditButton: "text-[#BF6E4E]",
    formFieldSuccessText: "text-emerald-700",
    alertText: "text-[#332D2A]",
    logoBox: "mb-2",
    logoImage: "h-10 w-10",
    socialButtonsBlockButton: "border-[#DBD4CB] bg-white hover:bg-[#F7F3EB]",
    formButtonPrimary: "bg-[#BF6E4E] hover:bg-[#A55C3D] text-white",
    formFieldInput: "border-[#D4CCC0] bg-white text-[#332D2A]",
    footerAction: "bg-transparent",
    dividerLine: "bg-[#DBD4CB]",
    alert: "bg-[#F7F3EB] border-[#DBD4CB]",
    otpCodeFieldInput: "border-[#D4CCC0]",
    formFieldRow: "gap-2",
    main: "gap-4",
  },
};

function AuthStateSync({
  onAuthStateChange,
  children,
}: {
  onAuthStateChange: (state: AuthState) => void;
  children: ReactNode;
}) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut, addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user: nextUser }) => {
      const userId = nextUser?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        qc.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);

  useEffect(() => {
    onAuthStateChange({
      isLoaded,
      isSignedIn: !!isSignedIn,
      user: user
        ? {
            id: user.id,
            emailAddresses: user.emailAddresses.map((e) => ({
              emailAddress: e.emailAddress,
            })),
          }
        : null,
      signOut: async (opts) => {
        await signOut(opts);
        markSessionHint(false);
      },
    });
    if (isLoaded && isSignedIn) markSessionHint(true);
  }, [isLoaded, isSignedIn, user, signOut, onAuthStateChange]);

  return <>{children}</>;
}

export default function ClerkBridgeProvider({
  onAuthStateChange,
  children,
}: {
  onAuthStateChange: (state: AuthState) => void;
  children: ReactNode;
}) {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Welcome back to MyTravelPal",
            subtitle: "Sign in to save your travel plans",
          },
        },
        signUp: {
          start: {
            title: "Create your MyTravelPal account",
            subtitle: "Save and plan your dream trips",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <AuthStateSync onAuthStateChange={onAuthStateChange}>
        {children}
      </AuthStateSync>
    </ClerkProvider>
  );
}
