import Link from "next/link";
import type { ExerciseConfig, RoutineDay } from "@prisma/client";
import { Check, ChevronRight, Dumbbell, Layers3, Play, NotebookText, ChevronDown } from "lucide-react";
import SessionActionButtons from "@/components/SessionActionButtons";
import RichText from "@/components/RichText";
import { ButtonLink, EmptyState } from "@/components/ui";

type Workout = RoutineDay & {
  status: string;
  exercises: (ExerciseConfig & { logged: number })[];
};

function coverFor(day: Workout) {
  if (day.isRestDay) return "conditioning";
  if (/leg|lower|squat/i.test(day.dayName)) return "squat";
  if (/pull|back/i.test(day.dayName)) return "train";
  if (/cardio|run/i.test(day.dayName)) return "conditioning";
  return ["lift", "barbell", "strength", "weights", "bench"][(day.dayNumber - 1) % 5];
}

export default function DayBoard({ routine, totalDays }: { routine: Workout; totalDays: number }) {
  const { dayName, dayNumber, isRestDay, exercises, status } = routine;
  const next = status === "IDLE" && !isRestDay ? exercises.find((ex) => ex.logged < ex.sets) : undefined;
  const complete = status === "COMPLETED";
  const sets = exercises.reduce((total, ex) => total + (complete ? ex.logged : ex.sets), 0);
  const movementCount = complete ? exercises.filter((ex) => ex.logged > 0).length : exercises.length;
  const started = exercises.some((ex) => ex.logged > 0);
  const done = exercises.filter((ex) => ex.logged >= ex.sets).length;
  const exerciseUrl = (id: string) => "/exercise/" + id + "?dayName=" + encodeURIComponent(dayName);

  return (
    <>
      <section className="workout-cover">
        <div className="photo" style={{ backgroundImage: "url(/sport/" + coverFor(routine) + ".jpg)" }} />
        <div className="frame">
          <p className="section-label">
            {complete ? (
              <>
                <Check size={18} /> {isRestDay ? "Recovery complete" : "Workout complete"}
              </>
            ) : (
              <>
                Day {String(dayNumber).padStart(2, "0")} / {String(totalDays).padStart(2, "0")}
              </>
            )}
          </p>
          <h1>{dayName}</h1>
          <div className="workout-meta">
            {isRestDay ? (
              "Recovery day"
            ) : (
              <>
                <span>
                  <Dumbbell size={17} />
                  {movementCount} {movementCount === 1 ? "exercise" : "exercises"}
                </span>
                <span>
                  <Layers3 size={17} />
                  {sets} {sets === 1 ? "set" : "sets"}
                  {complete && " logged"}
                </span>
              </>
            )}
            {status === "SKIPPED" && <span>Day skipped</span>}
          </div>
          {complete && (
            <ButtonLink className="start-training" href="/history" iconRight={<ChevronRight size={18} />}>
              View history
            </ButtonLink>
          )}
          {next && (
            <ButtonLink
              className="start-training"
              href={exerciseUrl(next.id)}
              icon={<Play size={16} fill="currentColor" />}
            >
              {started ? "Continue workout" : "Start workout"}
            </ButtonLink>
          )}
        </div>
      </section>

      <section className="lineup">
        <div className="section-heading">
          <h2>{isRestDay ? "Rest day" : "Exercises"}</h2>
          {!isRestDay && exercises.length > 0 && (
            <div className="completion">
              <progress aria-label="Exercises completed" value={done} max={exercises.length} />
              <span>
                {done} / {exercises.length} done
              </span>
            </div>
          )}
        </div>
        {routine.description && (
          <details className="session-notes">
            <summary>
              <NotebookText size={17} /> Session brief <ChevronDown size={16} />
            </summary>
            <RichText html={routine.description} className="pb-5 text-body text-fg-muted" />
          </details>
        )}
        {isRestDay && !complete && (
          <p className="my-6 text-fg-muted">
            No exercises scheduled. Mark this day complete when you’re ready to move on.
          </p>
        )}
        {!isRestDay && exercises.length === 0 && (
          <EmptyState
            title="No exercises yet"
            message="Add exercises to this day in your routine."
            action={<ButtonLink href="/routines">Edit routine</ButtonLink>}
          />
        )}
        {!isRestDay &&
          exercises.map((ex, index) => (
            <Link
              className="movement"
              key={ex.id}
              href={exerciseUrl(ex.id)}
              data-active={ex.id === next?.id}
              data-done={ex.logged >= ex.sets}
            >
              <span className="movement-id">
                {ex.logged >= ex.sets ? <Check size={20} /> : String(index + 1).padStart(2, "0")}
              </span>
              <span className="movement-info">
                <strong>{ex.name}</strong>
                <span>
                  {[ex.targetMuscle, ex.targetWeight, ex.rpe && "RPE " + ex.rpe].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="movement-sets">
                {ex.sets} × {ex.reps}
              </span>
              <ChevronRight size={19} />
            </Link>
          ))}
        {complete && !isRestDay && (
          <Link href="/history/report" className="nut-action my-3">
            Review training &amp; next weights <ChevronRight size={16} />
          </Link>
        )}
        <SessionActionButtons dayName={dayName} currentStatus={status} />
      </section>
    </>
  );
}
