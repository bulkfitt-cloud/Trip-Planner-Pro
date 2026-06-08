import { lazy, Suspense } from "react";
import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Loader2 } from "lucide-react";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import { DeferredAuthProvider, RequireClerk } from "@/lib/auth";
import { UpgradeModalProvider } from "@/lib/upgradeModal";
import { CalcLimitModalProvider } from "@/lib/calcLimitModal";
import { CostViewProvider } from "@/lib/costView";
import { SavingsGoalProvider } from "@/lib/savingsGoal";
import { SectionsProvider } from "@/lib/sections";

const SignInPage = lazy(() => import("@/pages/SignInPage"));
const SignUpPage = lazy(() => import("@/pages/SignUpPage"));
const AdminPage = lazy(() => import("@/pages/AdminPage"));
const PlanTab = lazy(() => import("@/pages/PlanTab"));
const SaveTab = lazy(() => import("@/pages/SaveTab"));
const Calculate = lazy(() => import("@/pages/Calculate"));
const Compare = lazy(() => import("@/pages/Compare"));
const CanIDoBoth = lazy(() => import("@/pages/CanIDoBoth"));
const BillingPage = lazy(() => import("@/pages/BillingPage"));
const UpgradeSuccessPage = lazy(() => import("@/pages/UpgradeSuccessPage"));

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function AuthPageFallback() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );
}

function GuardedSignInPage() {
  return (
    <RequireClerk fallback={<AuthPageFallback />}>
      <SignInPage />
    </RequireClerk>
  );
}

function GuardedSignUpPage() {
  return (
    <RequireClerk fallback={<AuthPageFallback />}>
      <SignUpPage />
    </RequireClerk>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <DeferredAuthProvider>
            <UpgradeModalProvider>
              <CalcLimitModalProvider>
              <CostViewProvider>
                <SavingsGoalProvider>
                <SectionsProvider>
                  <Suspense fallback={<AuthPageFallback />}>
                    <Switch>
                      <Route path="/" component={Home} />
                      <Route path="/calculate" component={Calculate} />
                      <Route path="/compare" component={Compare} />
                      <Route path="/compare/both" component={CanIDoBoth} />
                      <Route path="/plan" component={PlanTab} />
                      <Route path="/save" component={SaveTab} />
                      <Route path="/sign-in/*?" component={GuardedSignInPage} />
                      <Route path="/sign-up/*?" component={GuardedSignUpPage} />
                      <Route path="/admin" component={AdminPage} />
                      <Route path="/billing" component={BillingPage} />
                      <Route path="/upgrade-success" component={UpgradeSuccessPage} />
                      {/* Back-compat: old tab URLs collapse to the simplified routes. */}
                      <Route path="/home"><Redirect to="/" /></Route>
                      <Route path="/dashboard"><Redirect to="/" /></Route>
                      <Route path="/trips"><Redirect to="/" /></Route>
                      <Route path="/my-trips"><Redirect to="/" /></Route>
                      <Route path="/more"><Redirect to="/" /></Route>
                      <Route component={NotFound} />
                    </Switch>
                  </Suspense>
                  <Toaster />
                </SectionsProvider>
                </SavingsGoalProvider>
              </CostViewProvider>
              </CalcLimitModalProvider>
            </UpgradeModalProvider>
          </DeferredAuthProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </WouterRouter>
  );
}

export default App;
