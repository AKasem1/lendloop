import { auth } from "@clerk/nextjs/server";
import { Suspense, type ReactNode } from "react";
import { DashboardNav } from "@/components/DashboardNav";
import { UserSync } from "@/components/UserSync";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-500">Loading…</p>}>
      <Protected>{children}</Protected>
    </Suspense>
  );
}

async function Protected({ children }: { children: ReactNode }) {
  await auth.protect();
  return (
    <UserSync>
      <DashboardNav />
      <main className="mx-auto w-full max-w-6xl px-6 py-8">{children}</main>
    </UserSync>
  );
}
