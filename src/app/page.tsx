import { getTrainingCycle } from "@/lib/trainingCycle";
import DaySelector from "@/components/DaySelector";
import { ButtonLink, EmptyState } from "@/components/ui";
import DayBoard from "./DayBoard";

export default async function Home({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  const schedule = await getTrainingCycle();
  if (!schedule) {
    return (
      <EmptyState title="Training unavailable" message="Reload the page to try loading your routine again." />
    );
  }
  if (!schedule.length) {
    return (
      <EmptyState
        title="Plan your first session"
        message="Choose a routine and add your training days."
        action={<ButtonLink href="/routines">Open routines</ButtonLink>}
      />
    );
  }

  const next =
    schedule.find((d) => d.status === "IDLE" && d.exercises.some((ex) => ex.logged > 0)) ??
    schedule.find((d) => d.status === "IDLE");
  const selected = schedule.find((d) => d.dayNumber === Number(day)) ?? next ?? schedule[0];

  return (
    <div className="training-layout">
      <DayBoard routine={selected} totalDays={schedule.length} />
      <DaySelector
        selectedDay={selected.dayNumber}
        days={schedule.map(({ dayNumber, dayName, status, isRestDay }) => ({
          dayNumber,
          dayName,
          status,
          isRestDay,
        }))}
      />
    </div>
  );
}
