import { Star } from "lucide-react";
import type { ReactNode } from "react";
import type { Category } from "../../convex/lib/validators";
import { ToolImage } from "@/components/ToolImage";
import { Badge } from "@/components/ui";
import { CATEGORY_LABELS } from "@/lib/labels";

export function ToolCard({
  name,
  category,
  isAvailable,
  trusted,
  meta,
  children,
}: {
  name: string;
  category: Category;
  isAvailable: boolean;
  trusted?: boolean;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
      <div className={`relative flex h-40 items-center justify-center ${isAvailable ? "bg-mint-50" : "bg-[#fdf0d8]"}`}>
        <ToolImage name={name} category={category} />
        <span className="absolute right-3 top-3">
          {isAvailable ? <Badge tone="leaf">Available</Badge> : <Badge tone="sun">On Loan</Badge>}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h2 className="text-lg font-medium leading-tight text-charcoal-800">{name}</h2>
        <p className="text-sm text-zinc-500">{CATEGORY_LABELS[category]}</p>
        {trusted && (
          <p className="mt-1.5 flex items-center gap-1 text-sm text-sun-500">
            <Star className="h-4 w-4 fill-sun-500" aria-hidden /> Trusted Lender
          </p>
        )}
        {meta && <div className="mt-1.5 text-sm text-zinc-600">{meta}</div>}
        {children && <div className="mt-auto pt-4">{children}</div>}
      </div>
    </li>
  );
}
