import { cn } from "@/lib/cn";

export function Logo({
  size = 38,
  className,
  mono = false,
}: {
  size?: number;
  className?: string;
  mono?: boolean;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M1 33L8 16H15L8 33Z M11 33L21 7H28L18 33Z M23 28L31 7H38L30 28Z"
        fill={mono ? "currentColor" : "#ff7937"}
      />
    </svg>
  );
}

export function LogoLockup({ className, size = 38 }: { className?: string; size?: number }) {
  return (
    <span className={cn("brand", className)}>
      <Logo size={size} className="brand-mark" />
      <span>Beast Tracker</span>
    </span>
  );
}
