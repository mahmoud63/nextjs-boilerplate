"use client";

import { cn } from "@/lib/cn";

export type TabItem<T extends string> = { value: T; label: string };

export function Tabs<T extends string>({ items, value, onChange, className }: {
  items: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("section-tabs", className)} role="tablist">
      {items.map(item => (
        <button type="button" key={item.value} role="tab" aria-selected={item.value === value}
          onClick={() => onChange(item.value)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}
