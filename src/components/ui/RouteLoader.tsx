import { cn } from "@/lib/cn";

export function RouteLoader({ label, compact = false, className }: {
  label: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div role="status" className={cn("animate-boot-in grid place-content-center gap-4 text-center text-sm text-fg-muted", compact ? "min-h-52" : "min-h-[55svh]", className)}>
      <span className="relative mx-auto h-1 w-32 overflow-hidden rounded-full bg-line">
        <span className="absolute inset-y-0 left-0 w-1/3 bg-accent-fill animate-scan" />
      </span>
      Loading {label.toLowerCase()}…
    </div>
  );
}
