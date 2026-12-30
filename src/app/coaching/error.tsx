"use client";
import { Button, ButtonLink } from "@/components/ui";
import { useTransition } from "react";
import s from "./coaching.module.css";

export default function CoachingErrorPage({ unstable_retry }: { unstable_retry: () => void }) {
  const [busy, start] = useTransition();
  return (
    <div className={s.stack} role="alert">
      <p className="section-label">Coaching</p>
      <h2>Couldn’t load coaching data</h2>
      <p>Try loading again to check the latest saved information before making another change.</p>
      <div className={s.row}>
        <Button loading={busy} onClick={() => start(() => unstable_retry())}>
          Try again
        </Button>
        <ButtonLink variant="secondary" href="/">
          Back to training
        </ButtonLink>
      </div>
    </div>
  );
}
