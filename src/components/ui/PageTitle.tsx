import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PageTitle({ title, eyebrow, right, className }: {
  title: string;
  eyebrow?: string;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("page-heading", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="section-label">{eyebrow}</p>}
        <h1>{title}</h1>
      </div>
      {right && <div className="heading-tools">{right}</div>}
    </div>
  );
}
