"use client";

import { SignInButton } from "@clerk/nextjs";
import { AuthLoading, Authenticated, Unauthenticated } from "convex/react";
import Link from "next/link";

const buttonClass =
  "inline-flex h-11 items-center rounded-full bg-emerald-700 px-6 text-sm font-medium text-white transition hover:bg-emerald-800";

export function AuthCta() {
  return (
    <>
      <Unauthenticated>
        <SignInButton mode="redirect" forceRedirectUrl="/dashboard">
          <button className={buttonClass}>Sign in to lend or borrow</button>
        </SignInButton>
      </Unauthenticated>
      <Authenticated>
        <Link href="/dashboard" className={buttonClass}>
          Go to dashboard
        </Link>
      </Authenticated>
      <AuthLoading>
        <span className={`${buttonClass} opacity-50`}>Loading…</span>
      </AuthLoading>
    </>
  );
}
