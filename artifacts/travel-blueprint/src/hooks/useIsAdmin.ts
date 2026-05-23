import { useEffect, useState } from "react";
import { useAuthState } from "@/lib/auth";
import { fetchIsAdmin } from "@/lib/api";

export function useIsAdmin(): boolean {
  const { isLoaded, isSignedIn } = useAuthState();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    fetchIsAdmin()
      .then((res) => {
        if (!cancelled) setIsAdmin(res.isAdmin);
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn]);

  return isAdmin;
}
