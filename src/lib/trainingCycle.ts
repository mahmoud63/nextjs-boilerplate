import { workoutStatus } from "./workoutStatus";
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
    const exercises = routine.exerciseIds.flatMap((id) => {
      const exercise = routine.exercises.find((item) => item.id === id);
      if (!exercise) return [];
      const log = session?.exercises.find((item) => item.exerciseName === exercise.name);
      return [{ ...exercise, logged: log?.sets.length ?? 0 }];
    });
    const result =
      session && workoutStatus(session, { activatedAt: null, routineDays: [{ ...routine, exercises }] });
    const status = result === "SKIPPED" || result === "COMPLETED" ? result : "IDLE";
    return { ...routine, exercises, status, sessionId: session?.id };
  });
}
