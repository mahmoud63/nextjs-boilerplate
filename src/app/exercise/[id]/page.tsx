import { getExerciseHistory, getTodaySession, getExerciseConfig, getAllRoutineDays } from "@/app/actions";
import Link from "next/link";
import { latestReview, isRecentSession } from "@/lib/training/store";
import { nextLabel } from "@/lib/training/analysis";
import styles from "@/app/history/report/report.module.css";
import { ChevronLeft, Link as LinkIcon, ExternalLink } from "lucide-react";
import SetLogger from "./SetLogger";
import HistoryChart from "./HistoryChart";
import HistoryList from "./HistoryList";
import ExerciseMedia from "@/components/ExerciseMedia";
import { normalizeType, TYPE_LABELS } from "@/lib/exerciseTypes";
import { Card, Chip, EmptyState, StatBlock, StatRow } from "@/components/ui";

export default async function ExercisePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ dayName?: string }>;
}) {
  const { id } = await params;
  const { dayName } = await searchParams;

  const [exerciseResult, daysResult] = await Promise.all([getExerciseConfig(id), getAllRoutineDays()]);
  const exercise = exerciseResult.data;
  if (!exercise) {
    return <EmptyState title="Exercise not found" message="This exercise is no longer available." />;
  }

  const parent = daysResult.data?.find((d) => (dayName ? d.dayName === dayName : d.exerciseIds.includes(id)));
  const activeDayName = dayName || parent?.dayName || "Unknown Day";
  const [historyResult, sessionResult, review] = await Promise.all([
    getExerciseHistory(exercise.name),
    getTodaySession(activeDayName),
    exercise.userId ? latestReview(exercise.userId) : null,
  ]);
  const history = historyResult.data ?? [];
  const current = sessionResult.data?.exercises.find((log) => log.exerciseName === exercise.name);
  const index = parent?.exerciseIds.indexOf(id) ?? -1;
  // Wrap to any earlier movements left unfinished when training out of order.
  const order =
    parent && index >= 0
      ? [...parent.exerciseIds.slice(index + 1), ...parent.exerciseIds.slice(0, index)]
      : [];
  const nextExerciseId =
    order.find((candidateId) => {
      const movement = parent?.exercises.find((item) => item.id === candidateId);
      if (!movement) return false;
      const logged = sessionResult.data?.exercises.find((log) => log.exerciseName === movement.name);
      return (logged?.sets.length ?? 0) < movement.sets;
    }) ?? null;
  const exerciseType = normalizeType(exercise.type);
  const unitLabel = exerciseType === "CARDIO" ? "Rounds" : "Sets";
  const lastSet = history.at(-1)?.sets.at(-1);
  const suggestion = review?.exercises.find((m) => m.name === exercise.name && m.kind === exerciseType);
  const changed =
    review && history.some((log) => new Date(log.date).getTime() > Date.parse(review.generatedAt));
  const showSuggestion =
    suggestion &&
    !changed &&
    isRecentSession(suggestion.lastDay) &&
    !current?.sets.length &&
    history.length > 0 &&
    suggestion.target === exercise.sets + " × " + exercise.reps;

  return (
    <div className="exercise-page animate-rise">
      <Link className="return-link" href={parent ? "/?day=" + parent.dayNumber : "/"}>
        <ChevronLeft size={17} /> {activeDayName}
      </Link>
      <div className="exercise-layout">
        <section className="prescription">
          <p className="section-label">{exercise.targetMuscle || TYPE_LABELS[exerciseType]}</p>
          <h1 className="feature-title">{exercise.name}</h1>
          <StatRow>
            <StatBlock label={unitLabel} value={exercise.sets} size="lg" />
            <StatBlock
              label={exerciseType === "TIMED" || exerciseType === "CARDIO" ? "Target" : "Reps"}
              value={exercise.reps}
            />
            <StatBlock
              label="Rest"
              value={/^\d+$/.test(exercise.rest) ? exercise.rest + " sec" : exercise.rest || "—"}
            />
          </StatRow>
          {(exercise.targetWeight || exercise.rpe) && (
            <div className="flex flex-wrap gap-2">
              {exercise.targetWeight && <Chip>{exercise.targetWeight}</Chip>}
              {exercise.rpe && <Chip>RPE {exercise.rpe}</Chip>}
            </div>
          )}
          {history.length > 0 && (
            <Link
              className={styles.tip}
              href={showSuggestion ? "/history/report#movement-" + suggestion.ref : "/history/report"}
            >
              {showSuggestion ? (
                <>
                  <span>Gemini · Next session</span>
                  <strong>{nextLabel(suggestion.decision, suggestion.nextKg, suggestion.kind)}</strong>
                </>
              ) : (
                <span>Training report &amp; next weights</span>
              )}
              <ExternalLink size={15} />
            </Link>
          )}
        </section>
        <section className="logging">
          <SetLogger
            key={exercise.id + activeDayName}
            exerciseId={exercise.id}
            exerciseName={exercise.name}
            exerciseType={exercise.type}
            dayName={activeDayName}
            dayNumber={parent?.dayNumber}
            nextSetNumber={(current?.sets.length ?? 0) + 1}
            targetSets={exercise.sets}
            nextExerciseId={nextExerciseId}
            lastSet={lastSet}
          />
        </section>
        <div className="exercise-guide space-y-4">
          {exercise.notes && (
            <Card>
              <p className="text-eyebrow uppercase text-fg-dim">Coach note</p>
              <p className="mt-2 text-body text-fg-muted">{exercise.notes}</p>
            </Card>
          )}

          <ExerciseMedia videoUrl={exercise.videoUrl} imageUrl={exercise.imageUrl} name={exercise.name} />

          {exercise.refLinks && exercise.refLinks.length > 0 && (
            <div>
              <p className="flex items-center gap-1.5 text-eyebrow uppercase text-fg-dim">
                <LinkIcon size={12} /> References
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {exercise.refLinks.map((ref, idx) => (
                  <a
                    key={idx}
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 border border-line-strong px-2.5 py-1.5 text-eyebrow uppercase text-fg-muted hover:border-accent hover:text-accent transition-colors"
                  >
                    {ref.label} <ExternalLink size={11} />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {history.length > 0 && (
        <section className="performance">
          <h2 className="subhead">Past performance</h2>
          <div className="performance-grid">
            <HistoryChart history={history} type={exerciseType} />
            <HistoryList history={history} type={exerciseType} />
          </div>
        </section>
      )}
    </div>
  );
}
