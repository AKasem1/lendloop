"use client";

import { useMutation } from "convex/react";
import { ArrowRight, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Category } from "../../convex/lib/validators";
import { ToolImage } from "@/components/ToolImage";
import { Button, inputClass } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { CATEGORY_LABELS } from "@/lib/labels";
import { localToday } from "@/lib/format";

export type BorrowTarget = { _id: Id<"tools">; name: string; category: Category };

export function BorrowDialog({ tool, onClose }: { tool: BorrowTarget | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const request = useMutation(api.loans.requestBorrow);
  const today = localToday();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (tool && !dialog.open) {
      setError(null);
      setSent(false);
      dialog.showModal();
    }
    if (!tool && dialog.open) dialog.close();
  }, [tool]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!tool) return;
    setPending(true);
    setError(null);
    try {
      await request({ toolId: tool._id, startDate, endDate });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-full max-w-sm overflow-hidden rounded-2xl p-0 shadow-xl backdrop:bg-black/40">
      {tool && (
        <>
          <div className="relative flex h-36 items-center justify-center bg-mint-50">
            <ToolImage name={tool.name} category={tool.category} />
            <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-md p-1 text-zinc-500 hover:bg-white/60" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="p-5">
            <h2 className="text-lg font-semibold text-charcoal-800">{tool.name}</h2>
            <p className="text-sm text-zinc-500">{CATEGORY_LABELS[tool.category]}</p>
            {sent ? (
              <div className="mt-4 grid gap-3">
                <p className="rounded-md bg-mint-50 p-3 text-sm text-forest-800">
                  Request sent! The lender has been notified. Track it under My Requests.
                </p>
                <Button onClick={onClose}>Done</Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 grid gap-3">
                <p className="text-sm font-semibold">Select Borrow Dates</p>
                <div className="flex items-center gap-2">
                  <label className="flex-1">
                    <span className="sr-only">Start date</span>
                    <input
                      type="date"
                      required
                      min={today}
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (e.target.value > endDate) setEndDate(e.target.value);
                      }}
                      className={inputClass}
                    />
                  </label>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
                  <label className="flex-1">
                    <span className="sr-only">End date</span>
                    <input
                      type="date"
                      required
                      min={startDate}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className={inputClass}
                    />
                  </label>
                </div>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <Button type="submit" disabled={pending}>
                  {pending ? "Sending…" : "Submit Borrow Request"}
                </Button>
              </form>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
