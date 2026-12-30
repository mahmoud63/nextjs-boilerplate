"use client";

import { useState, useTransition } from "react";
import { updateSessionStatus } from "@/app/actions";
import { Check, FastForward } from "lucide-react";
import { Button } from "@/components/ui";

export default function SessionActionButtons({
  dayName,
  currentStatus,
}: {
  dayName: string;
  currentStatus?: string | null;
}) {
  const [isPending, startTransition] = useTransition();

  const [error, setError] = useState(false);
  const handleStatusUpdate = (status: "COMPLETED" | "SKIPPED") => {
    startTransition(async () => {
      setError(false);
      const res = await updateSessionStatus(dayName, status).catch(() => ({ success: false }));
      if (!res?.success) setError(true);

      // The dashboard picks the next unfinished day only when no ?day= is pinned in
      // the URL. Reopening the app restores the last URL, so a finished day would
      // stay in focus forever. Drop the param (without navigating away, so the
      // completed state stays visible) and the next open lands on the next day.
      if (res?.success && typeof window !== "undefined" && window.location.search) {
        window.history.replaceState(null, "", window.location.pathname);
      }
    });
  };

  const isCompleted = currentStatus === "COMPLETED";
  const isSkipped = currentStatus === "SKIPPED";
  const isDisabled = isPending || isCompleted || isSkipped;

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
      <Button
        variant="secondary"
        size="md"
        onClick={() => handleStatusUpdate("COMPLETED")}
        disabled={isDisabled}
        loading={isPending}
        icon={<Check size={18} />}
      >
        {isPending ? "Updating" : isCompleted ? "Completed" : "Mark day complete"}
      </Button>

      {error && (
        <p role="alert" className="text-danger text-sm">
          Couldn’t update your day. Try again.
        </p>
      )}
      <Button
        variant="ghost"
        size="md"
        onClick={() => handleStatusUpdate("SKIPPED")}
        disabled={isDisabled}
        loading={isPending}
        icon={<FastForward size={16} />}
      >
        {isPending ? "Updating" : isSkipped ? "Skipped" : "Skip day"}
      </Button>
    </div>
  );
}
