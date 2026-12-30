type Target = { name: string; sets: number };
type Logged = { exerciseName: string; sets: unknown[] };
export function completedTargets(targets: Target[], logs: Logged[]) {
  return (
    targets.length > 0 &&
    targets.every(
      (target) =>
        target.sets > 0 &&
        (logs.find((l) => l.exerciseName === target.name)?.sets.length ?? 0) >= target.sets,
    )
  );
}

// Explicit choices take precedence. Only infer progress against the plan that
// was active at the time, never against a subsequent routine with the same name.
export function workoutStatus(
  session: { date: Date; dayName: string; status: string; exercises: Logged[] },
  plan?: {
    activatedAt: Date | null;
    routineDays: { dayName: string; isRestDay: boolean; exercises: Target[] }[];
  } | null,
) {
  const marker = session.exercises.find((e) => e.exerciseName.startsWith("SYSTEM_STATUS_"));
  const status = marker?.exerciseName.slice("SYSTEM_STATUS_".length) ?? session.status;
  if (status === "SKIPPED" || status === "COMPLETED") return status;
  if (!plan || (plan.activatedAt && session.date < plan.activatedAt)) return "PENDING";
  const day = plan.routineDays.find((d) => d.dayName === session.dayName && !d.isRestDay);
  return day && completedTargets(day.exercises, session.exercises) ? "COMPLETED" : "PENDING";
}
