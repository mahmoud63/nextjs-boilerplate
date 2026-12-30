import { redirect } from "next/navigation";
import {
  getWeightHistory,
  getCurrentUser,
  getAllExercises,
  getWorkoutHistory,
  getRoutineProfiles,
} from "@/app/actions";
import { getTrainingCycle } from "@/lib/trainingCycle";
import HistoryManager from "./HistoryManager";

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [weight, library, workouts, routines] = await Promise.all([
    getWeightHistory(),
    getAllExercises(),
    getWorkoutHistory(),
    getRoutineProfiles(),
  ]);
  const profiles = routines.data ?? [];
  const schedule = await getTrainingCycle(profiles.find((profile) => profile.isActive)?.id);
  const completed = schedule?.filter((day) => day.status === "COMPLETED") ?? [];
  const stats = schedule && {
    completed: completed.length,
    skipped: schedule.filter((day) => day.status === "SKIPPED").length,
    remaining: schedule.filter((day) => day.status === "IDLE").length,
  };

  return (
    <div className="animate-rise">
      <HistoryManager
        initialView={(await searchParams).view === "body" ? "body" : "training"}
        initialLogs={weight.data ?? []}
        userHeight={user.height}
        cycleStats={stats}
        completedSessionIds={completed.flatMap((day) => (day.sessionId ? [day.sessionId] : []))}
        exercises={library.data ?? []}
        workoutHistory={workouts.data ?? []}
        profiles={profiles}
      />
    </div>
  );
}
