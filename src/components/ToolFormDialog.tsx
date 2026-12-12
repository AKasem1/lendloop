"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { ToolForm, type ToolInput } from "@/components/ToolForm";

export function ToolFormDialog({
  open,
  title,
  initial,
  submitLabel,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  initial?: ToolInput;
  submitLabel: string;
  onSubmit: (input: ToolInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-full max-w-lg rounded-2xl p-0 shadow-xl backdrop:bg-black/40"
    >
      <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
        <h2 className="text-lg font-semibold text-forest-900">{title}</h2>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>
      {open && (
        <div className="p-5">
          <ToolForm initial={initial} submitLabel={submitLabel} onSubmit={onSubmit} onCancel={onClose} bare />
        </div>
      )}
    </dialog>
  );
}
