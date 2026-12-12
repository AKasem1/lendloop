"use client";

import { UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

export default function DashboardPage() {
  const me = useQuery(api.users.me, {});
  return (
    <main className="mx-auto w-full max-w-5xl p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Welcome, {me?.name}</h1>
        <UserButton />
      </div>
      <p className="mt-2 text-sm text-zinc-500">Role: {me?.role}</p>
    </main>
  );
}
