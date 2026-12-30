import { createHash } from "node:crypto";
import prisma from "@/lib/db";
import { buildSnapshot } from "./analysis";
import { reportData, type SavedReview } from "./report";

export async function loadSnapshot(userId: string, weeks: number) {
  const now = new Date();
  const since = new Date(now.getTime() - weeks * 7 * 86400000);
  const [logs, configs] = await Promise.all([
    prisma.exerciseLog.findMany({
      where: {
        date: { gte: since, lte: now },
        NOT: { exerciseName: { startsWith: "SYSTEM_" } },
        workoutSession: {
          is: {
            userId,
            dayName: { not: "SYSTEM_CYCLE_MARKER" },
            exercises: { none: { exerciseName: "SYSTEM_STATUS_SKIPPED" } },
          },
        },
      },
      select: { date: true, exerciseName: true, sets: true },
      orderBy: [{ date: "desc" }, { id: "asc" }],
    }),
    prisma.exerciseConfig.findMany({
      where: { userId },
      orderBy: { id: "asc" },
      select: {
        name: true,
        type: true,
        sets: true,
        reps: true,
        targetMuscle: true,
        routineDays: {
          where: { userId, isRestDay: false, routineProfile: { is: { userId, isActive: true } } },
          select: { id: true },
          take: 1,
        },
      },
    }),
  ]);
  const snapshot = buildSnapshot(
    logs,
    configs.map(({ routineDays, ...c }) => ({ ...c, active: routineDays.length > 0 })),
    weeks,
    now,
  );
  const signature = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
  return { snapshot, signature };
}

export async function latestReview(userId: string): Promise<SavedReview | null> {
  const saved = await prisma.trainingReview.findUnique({
    where: { userId },
    select: { model: true, generatedAt: true, data: true },
  });
  if (!saved) return null;
  const parsed = reportData.safeParse(saved.data);
  return parsed.success
    ? { ...parsed.data, generatedAt: saved.generatedAt.toISOString(), model: saved.model }
    : null;
}

export function isRecentSession(day: string) {
  return Date.now() - Date.parse(day) <= 21 * 86400000;
}
