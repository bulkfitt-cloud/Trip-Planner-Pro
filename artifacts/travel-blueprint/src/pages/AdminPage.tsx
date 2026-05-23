import { useEffect, useState } from "react";
import { useAuthState } from "@/lib/auth";
import {
  fetchAdminUsers,
  fetchIsAdmin,
  type AdminUsersResponse,
} from "@/lib/api";
import { Loader2, Users, Crown, FileDown, ShieldAlert, LogIn, ArrowLeft } from "lucide-react";
import { Link } from "wouter";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function formatRelative(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const then = new Date(iso).getTime();
  const diffMs = Date.now() - then;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export default function AdminPage() {
  const { isLoaded, isSignedIn, requestClerk } = useAuthState();
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Force Clerk to load on this page since signed-in status is required.
  useEffect(() => {
    requestClerk?.();
  }, [requestClerk]);

  // Probe admin status as soon as auth resolves.
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setChecking(false);
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const probe = await fetchIsAdmin();
        if (cancelled) return;
        setIsAdmin(probe.isAdmin);
        setAdminConfigured(probe.configured);
      } catch (err) {
        if (cancelled) return;
        setIsAdmin(false);
        setError((err as Error).message);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn]);

  // Load users when admin confirmed.
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    setLoading(true);
    fetchAdminUsers({ limit: 200 })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError((err as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  // ---------- Render states ----------

  if (!isLoaded || checking) {
    return (
      <CenteredState>
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading…</p>
      </CenteredState>
    );
  }

  if (!isSignedIn) {
    return (
      <CenteredState>
        <ShieldAlert className="w-10 h-10 text-muted-foreground" />
        <h1 className="text-xl font-serif font-bold">Sign in required</h1>
        <p className="text-sm text-muted-foreground text-center max-w-sm">
          The admin area is only available to signed-in administrators.
        </p>
        <a
          href={`${basePath}/sign-in?redirect_url=${encodeURIComponent(
            window.location.pathname,
          )}`}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium hover:bg-primary/90"
        >
          <LogIn className="w-4 h-4" /> Sign in
        </a>
      </CenteredState>
    );
  }

  if (!isAdmin) {
    return (
      <CenteredState>
        <ShieldAlert className="w-10 h-10 text-amber-500" />
        <h1 className="text-xl font-serif font-bold">Not authorised</h1>
        {!adminConfigured ? (
          <p className="text-sm text-muted-foreground text-center max-w-md">
            No admin emails are configured yet. Add your email to the{" "}
            <code className="text-foreground bg-muted px-1.5 py-0.5 rounded">
              ADMIN_EMAILS
            </code>{" "}
            environment variable to unlock this page.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground text-center max-w-md">
            Your account doesn't have admin access. If this is unexpected,
            check that your email is in the <code>ADMIN_EMAILS</code> list.
          </p>
        )}
        <Link
          href="/"
          className="text-xs text-primary hover:underline inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3 h-3" /> Back to app
        </Link>
      </CenteredState>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="bg-primary text-primary-foreground py-6 px-4 sm:px-8 mb-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest opacity-70">
              MyTravelPal · Admin
            </p>
            <h1 className="text-2xl font-serif font-bold">Users</h1>
          </div>
          <Link
            href="/"
            className="text-xs text-primary-foreground/80 hover:text-primary-foreground border border-primary-foreground/20 hover:border-primary-foreground/50 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3 h-3" /> Back to app
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6">
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {data && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
            <StatCard
              icon={Users}
              label="Total users"
              value={data.totals.total}
            />
            <StatCard
              icon={Crown}
              label="Premium members"
              value={data.totals.premium}
              tone="primary"
            />
            <StatCard
              icon={FileDown}
              label="Free export used"
              value={data.totals.freeExportUsed}
            />
          </div>
        )}

        {loading && !data ? (
          <CenteredState>
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </CenteredState>
        ) : data && data.users.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground text-sm">
            No users yet — once someone signs in, they'll appear here.
          </div>
        ) : data ? (
          <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">User</th>
                    <th className="text-left px-4 py-3 font-semibold">
                      Signed up
                    </th>
                    <th className="text-left px-4 py-3 font-semibold">
                      Last seen
                    </th>
                    <th className="text-left px-4 py-3 font-semibold">Plan</th>
                    <th className="text-left px-4 py-3 font-semibold">
                      Free export
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.users.map((u) => (
                    <tr key={u.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {u.name ?? "—"}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {u.email ?? (
                            <span className="italic">No email captured yet</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
                        {formatDate(u.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
                        {formatRelative(u.lastSeenAt)}
                      </td>
                      <td className="px-4 py-3">
                        {u.isPremium ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold bg-primary/10 text-primary px-2 py-1 rounded-full">
                            <Crown className="w-3 h-3" /> Premium
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Free
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {u.freeExportUsedAt ? (
                          <span className="text-foreground">
                            Used {formatRelative(u.freeExportUsedAt)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            Not used
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 text-[11px] text-muted-foreground bg-muted/20 border-t border-border">
              Showing {data.users.length} of {data.totals.total} users
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: typeof Users;
  label: string;
  value: number;
  tone?: "default" | "primary";
}) {
  return (
    <div
      className={
        "rounded-2xl border p-4 " +
        (tone === "primary"
          ? "bg-primary/5 border-primary/20"
          : "bg-card border-border")
      }
    >
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
        <Icon className="w-3.5 h-3.5" />
        {label}
      </div>
      <div className="text-2xl font-bold tabular-nums text-foreground">
        {value.toLocaleString()}
      </div>
    </div>
  );
}

function CenteredState({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 p-6">
      {children}
    </div>
  );
}
