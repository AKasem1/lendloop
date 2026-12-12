"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";

// Upserts the Convex user row on sign-in, then renders children once it exists.
export function UserSync({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const sync = useMutation(api.users.syncCurrentUser);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");

  useEffect(() => {
    if (isAuthenticated) void sync({});
  }, [isAuthenticated, sync]);

  if (!me) return <p className="p-8 text-sm text-zinc-500">Loading your account…</p>;
  return <>{children}</>;
}
