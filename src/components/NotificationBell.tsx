"use client";

import { useMutation, useQuery } from "convex/react";
import { AlarmClock, Bell, CheckCircle2, Inbox, RotateCcw, XCircle, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import type { InboxKind } from "../../convex/lib/validators";
import { timeAgo } from "@/lib/format";
import { useNow } from "@/lib/useNow";

type Item = Pick<Doc<"notifications">, "_id" | "_creationTime" | "kind" | "toolName" | "actorName" | "read">;

const KINDS: Record<InboxKind, { icon: LucideIcon; tone: string; href: string; text: (n: Item) => string }> = {
  requested: { icon: Inbox, tone: "text-forest-700", href: "/dashboard/incoming", text: (n) => `${n.actorName} wants to borrow your ${n.toolName}` },
  approved: { icon: CheckCircle2, tone: "text-leaf-500", href: "/dashboard/requests", text: (n) => `${n.actorName} approved your request for the ${n.toolName}` },
  declined: { icon: XCircle, tone: "text-red-500", href: "/dashboard/requests", text: (n) => `${n.actorName} declined your request for the ${n.toolName}` },
  returned: { icon: RotateCcw, tone: "text-zinc-500", href: "/dashboard/requests", text: (n) => `${n.actorName} marked the ${n.toolName} as returned` },
  overdue: { icon: AlarmClock, tone: "text-sun-500", href: "/dashboard/requests", text: (n) => `Reminder: the ${n.toolName} is overdue — please return it` },
};

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const unread = useQuery(api.inbox.unreadCount, {}) ?? 0;
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapper} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative rounded-md p-1.5 text-zinc-600 transition hover:bg-zinc-100"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-sun-500 px-1 text-[10px] font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && <NotificationPanel onClose={() => setOpen(false)} hasUnread={unread > 0} />}
    </div>
  );
}

function NotificationPanel({ onClose, hasUnread }: { onClose: () => void; hasUnread: boolean }) {
  const items = useQuery(api.inbox.listMine, {});
  const markRead = useMutation(api.inbox.markRead);
  const markAllRead = useMutation(api.inbox.markAllRead);
  const router = useRouter();
  const now = useNow();

  function openItem(item: Item) {
    if (!item.read) void markRead({ notificationId: item._id });
    onClose();
    router.push(KINDS[item.kind].href);
  }

  return (
    <div
      role="dialog"
      aria-label="Notifications"
      className="absolute right-0 top-full z-30 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <h2 className="font-semibold text-forest-900">Notifications</h2>
        {hasUnread && (
          <button type="button" onClick={() => void markAllRead({})} className="text-sm text-forest-700 hover:underline">
            Mark all as read
          </button>
        )}
      </div>
      {items === undefined ? (
        <p className="p-6 text-center text-sm text-zinc-500">Loading…</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-zinc-500">
          <Bell className="h-6 w-6 text-zinc-300" aria-hidden />
          You&apos;re all caught up.
        </div>
      ) : (
        <ul className="max-h-96 divide-y divide-zinc-100 overflow-y-auto">
          {items.map((item) => {
            const { icon: Icon, tone, text } = KINDS[item.kind];
            return (
              <li key={item._id}>
                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className={`flex w-full gap-3 px-4 py-3 text-left text-sm transition hover:bg-zinc-50 ${item.read ? "" : "bg-mint-50/70"}`}
                >
                  <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${tone}`} aria-hidden />
                  <span className="flex-1">
                    <span className={item.read ? "text-zinc-600" : "font-medium text-charcoal-800"}>{text(item)}</span>
                    <span className="mt-0.5 block text-xs text-zinc-400">{timeAgo(item._creationTime, now)}</span>
                  </span>
                  {!item.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-leaf-500" aria-label="Unread" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
