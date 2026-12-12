"use client";

import { SignInButton } from "@clerk/nextjs";
import { AuthLoading, Authenticated, Unauthenticated } from "convex/react";
import { LogIn } from "lucide-react";
import Link from "next/link";

const primary =
  "inline-flex h-11 items-center gap-2 rounded-md bg-leaf-500 px-5 text-base font-medium text-white shadow-sm transition hover:bg-leaf-600";

export function AuthCta() {
  return (
    <>
      <Unauthenticated>
        <SignInButton mode="redirect" forceRedirectUrl="/dashboard">
          <button className={primary}>
            <LogIn className="h-4 w-4" aria-hidden />
            Sign in to lend or borrow
          </button>
        </SignInButton>
      </Unauthenticated>
      <Authenticated>
        <Link href="/dashboard" className={primary}>
          Go to dashboard
        </Link>
      </Authenticated>
      <AuthLoading>
        <span className={`${primary} opacity-60`}>Loading…</span>
      </AuthLoading>
    </>
  );
}
