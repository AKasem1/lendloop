import { AuthCta } from "@/components/AuthCta";
import { PublicToolList } from "@/components/PublicToolList";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-16">
      <header className="flex flex-col items-start gap-6">
        <span className="text-sm font-semibold tracking-wide text-emerald-700">LendLoop</span>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <p className="max-w-xl text-zinc-600">
          A neighborhood tool-lending board. List the drill gathering dust in your garage, borrow the
          ladder you need once a year.
        </p>
        <AuthCta />
      </header>

      <section className="mt-16">
        <h2 className="mb-4 text-lg font-semibold">Available now</h2>
        <PublicToolList />
      </section>
    </main>
  );
}
