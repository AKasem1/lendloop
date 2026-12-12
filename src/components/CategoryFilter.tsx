"use client";

import { CATEGORIES, type Category } from "../../convex/lib/validators";
import { CATEGORY_LABELS } from "@/lib/labels";

export function CategoryFilter({
  value,
  onChange,
}: {
  value: Category | undefined;
  onChange: (value: Category | undefined) => void;
}) {
  const options: (Category | undefined)[] = [undefined, ...CATEGORIES];
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
      {options.map((option) => {
        const active = option === value;
        return (
          <button
            key={option ?? "all"}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
              active
                ? "border-forest-800 bg-forest-800 text-white"
                : "border-zinc-300 bg-white text-charcoal-800 hover:border-zinc-400"
            }`}
          >
            {option ? CATEGORY_LABELS[option] : "All"}
          </button>
        );
      })}
    </div>
  );
}
