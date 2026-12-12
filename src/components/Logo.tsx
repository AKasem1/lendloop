import { Link2 } from "lucide-react";
import Link from "next/link";

export function Logo({ size = "md" }: { size?: "sm" | "md" }) {
  const text = size === "sm" ? "text-base" : "text-xl";
  return (
    <Link href="/" className={`flex items-center gap-1.5 font-semibold text-forest-900 ${text}`}>
      <Link2 className={size === "sm" ? "h-4 w-4" : "h-6 w-6"} strokeWidth={2.25} aria-hidden />
      LendLoop
    </Link>
  );
}
