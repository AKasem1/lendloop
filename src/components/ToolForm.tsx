"use client";

import { useState, type FormEvent } from "react";
import { CATEGORIES, CONDITIONS, type Category, type Condition } from "../../convex/lib/validators";
import { Button, inputClass } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { CATEGORY_LABELS, CONDITION_LABELS } from "@/lib/labels";

export type ToolInput = { name: string; category: Category; condition: Condition; description: string };

const EMPTY: ToolInput = { name: "", category: "power_tools", condition: "good", description: "" };

export function ToolForm({
  initial = EMPTY,
  submitLabel,
  onSubmit,
  onCancel,
  bare = false,
}: {
  initial?: ToolInput;
  submitLabel: string;
  onSubmit: (input: ToolInput) => Promise<unknown>;
  onCancel?: () => void;
  bare?: boolean;
}) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const nameError = values.name.trim().length > 0 && values.name.trim().length < 2 ? "At least 2 characters." : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await onSubmit(values);
      if (!onCancel) setValues(EMPTY);
      onCancel?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`grid gap-3 sm:grid-cols-2 ${bare ? "" : "rounded-xl border border-zinc-200 bg-white p-4"}`}
    >
      <label className="grid gap-1 text-sm sm:col-span-2">
        Name
        <input
          className={inputClass}
          value={values.name}
          maxLength={80}
          required
          onChange={(e) => setValues({ ...values, name: e.target.value })}
          placeholder="e.g. Cordless drill"
        />
        {nameError && <span className="text-xs text-red-600">{nameError}</span>}
      </label>
      <label className="grid gap-1 text-sm">
        Category
        <select
          className={inputClass}
          value={values.category}
          onChange={(e) => setValues({ ...values, category: e.target.value as Category })}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Condition
        <select
          className={inputClass}
          value={values.condition}
          onChange={(e) => setValues({ ...values, condition: e.target.value as Condition })}
        >
          {CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {CONDITION_LABELS[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm sm:col-span-2">
        Short description
        <textarea
          className={inputClass}
          rows={2}
          maxLength={500}
          value={values.description}
          onChange={(e) => setValues({ ...values, description: e.target.value })}
          placeholder="Anything a borrower should know"
        />
        <span className="text-right text-xs text-zinc-400">{values.description.length}/500</span>
      </label>
      {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending || !!nameError}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
