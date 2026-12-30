import type { Prisma } from "@prisma/client";
import { newId, CoachingError } from "./access";
import { sanitizeHtml } from "../sanitize";

export const planSelection = {
  name: true,
  userId: true,
  routineDays: {
    orderBy: { dayNumber: "asc" },
    select: {
      userId: true,
      dayName: true,
      dayNumber: true,
      description: true,
      isRestDay: true,
      exerciseIds: true,
      exercises: {
        select: {
          id: true,
          userId: true,
          name: true,
          type: true,
          sets: true,
          reps: true,
          rest: true,
          rpe: true,
          targetMuscle: true,
          targetWeight: true,
          notes: true,
        },
      },
    },
  },
} satisfies Prisma.RoutineProfileSelect;
type Source = Prisma.RoutineProfileGetPayload<{ select: typeof planSelection }>;

// Copy both sides of Mongo's day/exercise relation, keeping exercise order and
// reusing a single new exercise when it is programmed on multiple days.
export function copyPlan(source: Source, coachId: string, userId: string, profileId: string) {
  if (source.userId !== coachId || coachId === userId) throw new CoachingError("Routine unavailable.");
  const copies = new Map<
    string,
    Prisma.ExerciseConfigCreateManyInput & { routineDayIds: string[]; id: string }
  >();
  const days = source.routineDays.map((day) => {
    if (day.userId !== coachId) throw new CoachingError("One day no longer belongs to your routine.");
    const id = newId();
    const available = new Map(day.exercises.map((e) => [e.id, e]));
    const exerciseIds = day.isRestDay
      ? []
      : day.exerciseIds.map((key) => {
          const exercise = available.get(key);
          if (!exercise || exercise.userId !== coachId)
            throw new CoachingError("An exercise is missing or unavailable. Review your routine first.");
          let copy = copies.get(key);
          if (!copy) {
            const { name, type, sets, reps, rest, rpe, targetMuscle, targetWeight, notes } = exercise;
            copy = {
              id: newId(),
              userId,
              name,
              type,
              sets,
              reps,
              rest,
              rpe,
              targetMuscle,
              targetWeight,
              notes: notes ? sanitizeHtml(notes) : null,
              refLinks: [],
              routineDayIds: [],
            };
            copies.set(key, copy);
          }
          if (!copy.routineDayIds.includes(id)) copy.routineDayIds.push(id);
          return copy.id;
        });
    return {
      id,
      userId,
      routineProfileId: profileId,
      dayNumber: day.dayNumber,
      dayName: day.dayName,
      description: sanitizeHtml(day.description),
      isRestDay: day.isRestDay,
      exerciseIds,
    };
  });
  if (!copies.size)
    throw new CoachingError("Add an exercise to a training day before assigning this routine.");
  return { days, exercises: [...copies.values()] };
}

export function assignmentName(source: string, existing: string[]) {
  const names = new Set(existing.map((n) => n.trim().toLowerCase()));
  const base = source.trim() || "Coach routine";
  let name = base;
  for (let i = 2; names.has(name.toLowerCase()); i++) name = base + " (" + i + ")";
  return name;
}

export async function assignPlan(
  db: Prisma.TransactionClient,
  coachId: string,
  userId: string,
  sourceId: string,
  activate: boolean,
) {
  const source = await db.routineProfile.findFirst({
    where: { id: sourceId, userId: coachId },
    select: planSelection,
  });
  if (!source) throw new CoachingError("Choose a routine from your own library.");
  const id = newId();
  const { days, exercises } = copyPlan(source, coachId, userId, id);
  const now = new Date();
  // Preserve loose days for accounts that haven't opened their routine library yet.
  const loose = { userId, OR: [{ routineProfileId: { isSet: false } }, { routineProfileId: null }] };
  if (await db.routineDay.findFirst({ where: loose, select: { id: true } })) {
    const fallback = await db.routineProfile.create({
      data: {
        userId,
        name: "Original routine",
        isActive: !activate && !(await db.routineProfile.findFirst({ where: { userId, isActive: true } })),
      },
    });
    await db.routineDay.updateMany({ where: loose, data: { routineProfileId: fallback.id } });
  }
  const profiles = await db.routineProfile.findMany({
    where: { userId },
    select: { name: true, isActive: true },
  });
  const name = assignmentName(
    source.name,
    profiles.map((p) => p.name),
  );
  const active = profiles.some((p) => p.isActive);
  if (!activate && !active)
    throw new CoachingError(
      "This trainee has no active plan. Choose “Start now” to set their first routine.",
    );
  if (activate)
    await db.routineProfile.updateMany({ where: { userId, isActive: true }, data: { isActive: false } });
  await db.routineProfile.create({
    data: { id, userId, name, isActive: activate, activatedAt: activate ? now : null },
  });
  await db.exerciseConfig.createMany({ data: exercises });
  await db.routineDay.createMany({ data: days });
  if (activate)
    await db.workoutSession.create({ data: { userId, date: now, dayName: "SYSTEM_CYCLE_MARKER" } });
  return { id, name };
}
