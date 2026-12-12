import { ArrowRight, Zap } from "lucide-react";
import Image from "next/image";
import { AuthCta } from "@/components/AuthCta";
import { PublicToolList } from "@/components/PublicToolList";

const STEPS = [
  { title: "List", body: "Add the tools gathering dust in your garage, with their condition and a short note." },
  { title: "Request", body: "Pick dates for what you need. The owner gets notified instantly and approves or declines." },
  { title: "Return", body: "Hand it back and mark it returned. Overdue loans get a friendly automated reminder." },
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="relative isolate flex min-h-[560px] items-center justify-center overflow-hidden px-6 py-24 text-center text-white">
        <Image src="/images/hero.webp" alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/45 via-black/35 to-black/55" />
        <div className="flex max-w-3xl flex-col items-center">
          <h1 className="text-6xl font-bold tracking-tight drop-shadow-md sm:text-7xl">LendLoop</h1>
          <p className="mt-3 text-2xl font-semibold drop-shadow sm:text-3xl">
            Borrow what you need. Lend what you don&apos;t.
          </p>
          <p className="mt-5 text-lg text-white/90 drop-shadow">
            A simple, automated neighborhood tool board.
            <br className="hidden sm:block" /> Share with neighbors, save money, build community.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <AuthCta />
            <a
              href="#how-it-works"
              className="inline-flex h-11 items-center rounded-md border border-white/70 bg-white/10 px-5 text-base font-medium backdrop-blur-sm transition hover:bg-white/20"
            >
              How it works
            </a>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 py-14">
        <h2 className="mb-6 text-2xl font-medium text-charcoal-800">
          Available in Your Neighborhood <span className="text-zinc-500">(Read-Only Preview)</span>
        </h2>
        <PublicToolList />
        <p className="mt-8 inline-block rounded-xl border border-zinc-200 bg-white px-5 py-3 text-lg shadow-sm">
          Sign in to request, list tools, and manage loans
        </p>
      </section>

      <section id="how-it-works" className="scroll-mt-8 border-t border-zinc-200 bg-white">
        <div className="mx-auto grid w-full max-w-5xl gap-10 px-6 py-14 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-medium text-forest-900">How it works</h2>
            <ol className="mt-6 grid gap-5">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-800 text-sm font-semibold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-medium">{step.title}</p>
                    <p className="text-sm text-zinc-600">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="self-start rounded-2xl border border-zinc-200 bg-cream-50 p-6 shadow-sm">
            <p className="flex items-center gap-2 text-lg font-medium">
              <Zap className="h-5 w-5 text-sun-500" aria-hidden />
              n8n Automation Workflows
            </p>
            <ul className="mt-3 grid gap-2 text-sm text-zinc-700">
              {[
                ["Request created", "n8n webhook (HMAC verified)", "Email notification sent"],
                ["Overdue loan", "Daily schedule", "Reminder sent · logged to Convex"],
              ].map((flow) => (
                <li key={flow[0]} className="flex flex-wrap items-center gap-1.5">
                  {flow.map((part, i) => (
                    <span key={part} className="flex items-center gap-1.5">
                      {i > 0 && <ArrowRight className="h-3.5 w-3.5 text-zinc-400" aria-hidden />}
                      {part}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
