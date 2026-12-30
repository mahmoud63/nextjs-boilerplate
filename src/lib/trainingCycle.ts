import { getAllRoutineDays, getAllCycleSessions } from "@/app/actions";

// The dashboard and History count both explicit finishes and fully logged sessions.
export async function getTrainingCycle(profileId?: string) {
  const [daysResult, sessionsResult] = await Promise.all([
    getAllRoutineDays(profileId),
    getAllCycleSessions(),
  ]);
  if (!daysResult.success || !sessionsResult.success) return null;

  const days = daysResult.data ?? [];
  return days.map((routine) => {
    const session = sessionsResult.data?.find((s) => s.dayName === routine.dayName);
    const marker = session?.exercises.find((log) => log.exerciseName.startsWith("SYSTEM_STATUS_"));
    const exercises = routine.exerciseIds.flatMap((id) => {
      const exercise = routine.exercises.find((item) => item.id === id);
      if (!exercise) return [];
      const log = session?.exercises.find((item) => item.exerciseName === exercise.name);
      return [{ ...exercise, logged: log?.sets.length ?? 0 }];
    });
    const complete =
      !routine.isRestDay && exercises.length > 0 && exercises.every((ex) => ex.logged >= ex.sets);
    let status = "IDLE";
    if (marker?.exerciseName === "SYSTEM_STATUS_SKIPPED") status = "SKIPPED";
    else if (complete || marker?.exerciseName === "SYSTEM_STATUS_COMPLETED") status = "COMPLETED";
    return { ...routine, exercises, status, sessionId: session?.id };
  });
}
