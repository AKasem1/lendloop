import { auth } from "@clerk/nextjs/server";
import { Suspense, type ReactNode } from "react";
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
  return <UserSync>{children}</UserSync>;
}
