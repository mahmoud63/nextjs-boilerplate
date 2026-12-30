import { redirect } from "next/navigation";
import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { sumCalories, type Food, type ReportFields } from "@/lib/nutrition/fields";
import { trainingSessions } from "@/lib/progress";
import Stats from "./Stats";

export default async function StatsPage() {
  const user = await getCurrentUser();
  if (!user?.isActive) redirect("/login");
  return <Stats data={await loadProgress(user.id)} />;
}
async function loadProgress(userId: string) {
  // Include an extra day at the boundary for the viewer's local time zone.
  const since = new Date(Date.now() - 85 * 86400000);
  const from = since.toISOString().slice(0, 10);
  const [workouts, configs, weights, reports, entries, targets] = await Promise.all([
    prisma.workoutSession.findMany({
      where: { userId, date: { gte: since }, dayName: { not: "SYSTEM_CYCLE_MARKER" } },
      select: {
        date: true,
        status: true,
        dayName: true,
        exercises: { select: { exerciseName: true, sets: true } },
      },
    }),
    prisma.exerciseConfig.findMany({ where: { userId }, select: { name: true, type: true } }),
    prisma.weightLog.findMany({
      where: { userId, date: { gte: since } },
      select: { date: true, weight: true },
    }),
    prisma.bodyReport.findMany({
      where: { userId, measuredAt: { gte: from } },
      orderBy: { measuredAt: "asc" },
      select: { measuredAt: true, fields: true },
    }),
    prisma.meal.findMany({ where: { userId, day: { gte: from } }, select: { day: true, items: true } }),
    prisma.calorieTarget.findMany({
      where: { userId, OR: [{ singleDay: false }, { day: { gte: from } }] },
      select: { day: true, singleDay: true, calories: true },
    }),
  ]);
  const meals = entries.map((m) => ({ day: m.day, calories: sumCalories(m.items as Food[]) }));
  const scans = reports.flatMap((r) => {
    const weight = (r.fields as ReportFields)?.weight;
    return typeof weight === "number" ? [{ day: r.measuredAt.slice(0, 10), weight }] : [];
  });
  return { sessions: trainingSessions(workouts, configs), weights, targets, scans, meals };
}
