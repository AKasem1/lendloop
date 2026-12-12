"use client";

import { UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { Bell, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { Logo } from "@/components/Logo";


export function DashboardNav() {
  const pathname = usePathname();
  const me = useQuery(api.users.me, {});
  const counts = useQuery(api.loans.counts, {});
  const withCount = (label: string, n?: number) => (n ? `${label} (${n})` : label);
  const links = [
    { href: "/dashboard", label: "All Tools" },
    { href: "/dashboard/listings", label: "My Listings" },
    { href: "/dashboard/requests", label: withCount("My Requests", counts?.myRequests) },
    { href: "/dashboard/incoming", label: withCount("Incoming Requests", counts?.incoming) },
    ...(me?.role === "admin" ? [{ href: "/dashboard/admin", label: "Admin Panel" }] : []),
  ];
  const [open, setOpen] = useState(false);

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
        <Logo />
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/incoming"
            className="relative rounded-md p-1.5 text-zinc-600 hover:bg-zinc-100"
            aria-label={counts?.incoming ? `${counts.incoming} pending incoming requests` : "Incoming requests"}
          >
            <Bell className="h-5 w-5" />
            {!!counts?.incoming && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-sun-500" />}
          </Link>
          <span className="hidden text-sm font-medium sm:inline">{me?.name}</span>
          <UserButton />
          <button
            type="button"
            className="rounded-md p-1.5 text-zinc-600 hover:bg-zinc-100 sm:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      <nav
        className={`mx-auto w-full max-w-6xl px-6 sm:flex sm:gap-8 ${open ? "flex flex-col pb-2" : "hidden"}`}
        aria-label="Dashboard"
      >
        {links.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              aria-current={active ? "page" : undefined}
              className={`border-b-2 py-3 text-[15px] transition ${
                active
                  ? "border-forest-800 font-semibold text-forest-900"
                  : "border-transparent text-zinc-600 hover:text-forest-900"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
