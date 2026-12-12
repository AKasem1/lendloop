import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-sm font-medium text-leaf-500">404</p>
      <h1 className="text-2xl font-semibold text-forest-900">This page wandered off</h1>
      <p className="text-zinc-600">Like a borrowed ladder, it isn&apos;t where it should be.</p>
      <Link href="/" className="mt-2 rounded-lg bg-forest-800 px-4 py-2 text-sm font-medium text-white hover:bg-forest-900">
        Back to LendLoop
      </Link>
    </main>
  );
}
