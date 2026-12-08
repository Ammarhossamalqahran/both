"use client";

import { MessageSquarePlus, Settings2, Trash2, X } from "lucide-react";
import type { Conversation } from "@/lib/types";
import { cx, relativeTime } from "@/lib/utils";

export default function Sidebar({
  convos,
  activeId,
  open,
  onSelect,
  onNew,
  onDelete,
  onOpenSettings,
  onClose,
}: {
  convos: Conversation[];
  activeId: string | null;
  open: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}) {
  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
        />
      )}
      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-40 flex w-[268px] flex-col border-r border-line bg-ink-900/95 backdrop-blur-xl transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 lg:bg-ink-900/60",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-3.5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="relative flex h-6 w-6 items-center justify-center">
              <span className="absolute left-0 h-4 w-4 rounded-full border border-google/80" />
              <span className="absolute right-0 h-4 w-4 rounded-full border border-anthropic/80" />
            </span>
            <span className="text-[14px] font-semibold tracking-tight text-chalk">Both</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-2.5">
          <button
            type="button"
            onClick={onNew}
            className="flex w-full items-center gap-2 rounded-xl border border-line bg-ink-850/70 px-2.5 py-2 text-[12.5px] text-chalk transition hover:border-line-strong hover:bg-ink-800"
          >
            <MessageSquarePlus className="h-4 w-4 text-mist" /> New chat
          </button>
        </div>

        <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
          {convos.length === 0 && (
            <p className="px-2 py-3 text-[12px] text-mist-dim">No chats yet.</p>
          )}
          {convos.map((convo) => (
            <div
              key={convo.id}
              className={cx(
                "group flex items-center gap-1 rounded-lg px-2 py-1.5 transition",
                convo.id === activeId ? "bg-ink-800" : "hover:bg-ink-850",
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(convo.id)}
                className="min-w-0 flex-1 text-left"
              >
                <span
                  className={cx(
                    "block truncate text-[12.5px]",
                    convo.id === activeId ? "text-chalk" : "text-mist",
                  )}
                >
                  {convo.title}
                </span>
                <span className="block text-[10.5px] text-mist-dim">{relativeTime(convo.updatedAt)}</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(convo.id)}
                aria-label="Delete chat"
                className="rounded-md p-1 text-mist-dim opacity-0 transition hover:bg-ink-750 hover:text-red-300 group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </nav>

        <div className="border-t border-line p-2.5">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-mist transition hover:bg-ink-850 hover:text-chalk"
          >
            <Settings2 className="h-4 w-4" /> Settings &amp; API keys
          </button>
        </div>
      </aside>
    </>
  );
}
