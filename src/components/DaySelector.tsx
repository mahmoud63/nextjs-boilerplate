"use client";

import Link, { useLinkStatus } from "next/link";
import { Check, ChevronRight, Coffee, FastForward, LoaderCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import ResetCycleButton from "./ResetCycleButton";

type Day = { dayNumber: number; dayName: string; status: string; isRestDay: boolean };

function DayState({ day }: { day: Day }) {
  const { pending } = useLinkStatus();
  if (pending) return <LoaderCircle size={16} className="animate-spin" />;
  if (day.status === "COMPLETED") return <Check size={17} className="text-accent" />;
  if (day.status === "SKIPPED") return <FastForward size={16} />;
  if (day.isRestDay) return <Coffee size={16} />;
  return <ChevronRight size={16} />;
}

export default function DaySelector({ selectedDay, days }: { selectedDay: number; days: Day[] }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const item = list.current?.querySelector<HTMLElement>('[aria-current="step"]');
    const rail = list.current;
    if (rail && item && rail.scrollWidth > rail.clientWidth) {
      rail.scrollLeft = item.offsetLeft - (rail.clientWidth - item.offsetWidth) / 2;
    }
  }, [selectedDay]);

  const done = days.filter(day => day.status === "COMPLETED").length;
  const skipped = days.filter(day => day.status === "SKIPPED").length;
  return (
    <aside className="cycle">
      <div className="section-heading">
        <h2>Training cycle</h2>
        <ResetCycleButton />
      </div>
      <div className="cycle-summary">{done} of {days.length} days complete{skipped > 0 && " · " + skipped + " skipped"}</div>
      <div ref={list} className="day-list" aria-label="Training days">
        {days.map(day => (
          <Link key={day.dayNumber} href={"/?day=" + day.dayNumber} scroll={false}
            aria-current={selectedDay === day.dayNumber ? "step" : undefined}
            aria-label={["Day " + day.dayNumber, day.dayName, day.status.toLowerCase()].join(", ")}
            data-state={day.status}>
            <span className="day-index">{String(day.dayNumber).padStart(2, "0")}</span>
            <span className="day-name">{day.dayName}</span>
            <DayState day={day} />
          </Link>
        ))}
      </div>
    </aside>
  );
}
