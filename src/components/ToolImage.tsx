import { CookingPot, Drill, Hammer, Package, SprayCan, Sprout, Tent } from "lucide-react";
import Image from "next/image";
import type { Category } from "../../convex/lib/validators";

const BY_KEYWORD: [RegExp, string][] = [
  [/miter|mitre|circular|saw/i, "miter-saw"],
  [/drill|driver/i, "drill"],
  [/mower/i, "lawn-mower"],
  [/tent/i, "tent"],
  [/mixer/i, "stand-mixer"],
  [/ladder/i, "ladder"],
];

const BY_CATEGORY: Partial<Record<Category, string>> = {
  power_tools: "drill",
  garden: "lawn-mower",
  camping: "tent",
  kitchen: "stand-mixer",
  hand_tools: "ladder",
};

const ICONS = {
  power_tools: Drill,
  hand_tools: Hammer,
  garden: Sprout,
  kitchen: CookingPot,
  camping: Tent,
  cleaning: SprayCan,
  other: Package,
} satisfies Record<Category, unknown>;

export function toolImageSrc(name: string, category: Category): string | null {
  const slug = BY_KEYWORD.find(([re]) => re.test(name))?.[1] ?? BY_CATEGORY[category];
  return slug ? `/images/tools/${slug}.webp` : null;
}

export function ToolImage({ name, category, className = "h-28 w-36" }: { name: string; category: Category; className?: string }) {
  const src = toolImageSrc(name, category);
  if (!src) {
    const Icon = ICONS[category];
    return <Icon className={`${className} p-6 text-forest-700/50`} strokeWidth={1.25} aria-hidden />;
  }
  return (
    <Image src={src} alt="" width={320} height={240} className={`${className} object-contain mix-blend-multiply`} />
  );
}
