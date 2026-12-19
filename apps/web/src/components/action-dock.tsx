"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { ChatIcon, ExpandIcon, SearchIcon, ShieldIcon, TrashIcon } from "./icons";

export type OverlayId = "chat" | "search" | "reports" | "dead";
type GroupId = "ask" | "check";
type Icon = ComponentType<{ className?: string }>;

const GROUPS: {
  id: GroupId;
  label: string;
  icon: Icon;
  items: { id: OverlayId; label: string; hint: string; icon: Icon }[];
}[] = [
  {
    id: "ask",
    label: "Ask",
    icon: ChatIcon,
    items: [
      { id: "chat", label: "Chat", hint: "Ask, get cited answers", icon: ChatIcon },
      { id: "search", label: "Search", hint: "Find files and symbols", icon: SearchIcon },
    ],
  },
  {
    id: "check",
    label: "Check",
    icon: ShieldIcon,
    items: [
      { id: "reports", label: "Reports", hint: "Open a SARIF file", icon: ShieldIcon },
      { id: "dead", label: "Dead code", hint: "Unused files and exports", icon: TrashIcon },
    ],
  },
];

/**
 * Bottom-right dock. Hover opens a group's menu (ui-sdk Menu, controlled). A click pins it open,
 * which suits touch screens and keyboards. Minimized windows appear as chips beside the buttons.
 */
export function ActionDock({
  disabled,
  onOpen,
  minimized,
  onRestore,
}: {
  disabled: boolean;
  onOpen: (id: OverlayId) => void;
  minimized: { id: OverlayId; title: string }[];
  onRestore: (id: OverlayId) => void;
}) {
  const [menu, setMenu] = useState<GroupId | null>(null);
  const [pinned, setPinned] = useState(false);
  const leave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(leave.current), []);

  const close = () => {
    clearTimeout(leave.current);
    setMenu(null);
    setPinned(false);
  };

  return (
    <nav
      aria-label="Actions"
      className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] flex-wrap items-end justify-end gap-2"
    >
      {minimized.map((w) => (
        <button
          key={w.id}
          type="button"
          onClick={() => onRestore(w.id)}
          aria-label={`Restore ${w.title}`}
          className="chip h-11 shrink-0 border-[var(--line-strong)] bg-[var(--surface-2)] px-4 text-sm text-ink shadow-[0_8px_24px_rgba(0,0,0,0.45)] hover:bg-[var(--surface-3)]"
        >
          {w.title}
          <ExpandIcon className="text-muted" />
        </button>
      ))}

      {GROUPS.map((group) => {
        const open = menu === group.id;
        const GroupIcon = group.icon;
        return (
          <div
            key={group.id}
            onPointerEnter={() => {
              clearTimeout(leave.current);
              setMenu(group.id);
            }}
            onPointerLeave={() => {
              if (pinned) return;
              leave.current = setTimeout(() => setMenu(null), 180);
            }}
          >
            <Menu
              open={open}
              onOpenChange={(next, details) => {
                if (next) {
                  setMenu(group.id);
                  if (details.reason === "trigger-press") setPinned(true);
                  return;
                }
                // A click on the trigger while the pointer is only hovering pins the menu instead of closing it.
                if (details.reason === "trigger-press" && !pinned) {
                  details.cancel();
                  setPinned(true);
                  return;
                }
                close();
              }}
              onAction={(value) => {
                onOpen(value as OverlayId);
                close();
              }}
            >
              {/* The label sits in a span, and there is no aria-label: ui-sdk sizes a button with an
                  aria-label and a lone svg child as an icon-only square, which crushed these pills. */}
              <MenuTrigger
                disabled={disabled}
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-[var(--line-strong)] bg-[var(--surface-2)] px-5 text-sm font-medium text-ink shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-colors duration-150 hover:bg-[var(--surface-3)] data-[open]:border-[rgb(var(--accent-rgb)_/_0.5)] disabled:opacity-50"
              >
                <GroupIcon className="shrink-0 text-accent-ink" />
                <span>{group.label}</span>
              </MenuTrigger>
              <MenuContent
                side="top"
                align="end"
                sideOffset={8}
                className="flex w-64 flex-col gap-0.5 rounded-[var(--radius)] border border-[var(--line-strong)] bg-[var(--surface-2)] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.5)]"
              >
                {group.items.map((item) => {
                  const ItemIcon = item.icon;
                  return (
                    <MenuItem
                      key={item.id}
                      value={item.id}
                      className="flex cursor-pointer items-center gap-3 rounded-[8px] px-2.5 py-2 text-left text-sm text-ink-2 data-[highlighted]:bg-[var(--surface-3)] data-[highlighted]:text-ink data-[disabled]:opacity-50"
                    >
                      <ItemIcon className="shrink-0 text-accent-ink" />
                      <span className="flex min-w-0 flex-col">
                        <span className="text-ink">{item.label}</span>
                        <span className="text-xs text-muted">{item.hint}</span>
                      </span>
                    </MenuItem>
                  );
                })}
              </MenuContent>
            </Menu>
          </div>
        );
      })}
    </nav>
  );
}
