import type { Prisma, PlannedMeal } from "@prisma/client";
import prisma from "../db";
import { shiftDay, targetForDay, sumCalories, type Food } from "./fields";
import {
  planFood,
  plannedDays,
  weekStart,
  type PlanChange,
  type PlanEntry,
  type PlanRef,
  type PlanWeek,
} from "./plans";
import { CoachingError, requireTrainee } from "../coaching/access";

type DB = Prisma.TransactionClient;
export class PlanError extends Error {}
export function toEntry(row: PlannedMeal, items?: Food[], link?: string): PlanEntry {
  const logged = !!items;
  const changedMeal =
    items &&
    (items.length !== 1 ||
      items[0].name !== row.name ||
      items[0].calories !== row.calories ||
      items[0].portion !== row.portion);
  return {
    id: row.id,
    revision: row.revision,
    day: row.day,
    category: row.category,
    ...planFood(row),
    logged,
    actual: changedMeal
      ? { name: items.map((i) => i.name).join(", "), calories: sumCalories(items) }
      : undefined,
    fromCoach: !!row.coachLink,
    assignedHere: !!link&&row.coachLink===link,
    canEdit: !logged && (!link || row.coachLink === link),
  };
}
export async function plannerOwner(db: DB, actor: string, link?: string, writing = false) {
  if (!link) return actor;
  const { trainee } = await requireTrainee(db, actor, link);
  if (writing) {
    const lock = await db.coachingLink.updateMany({
      where: { traineeId: trainee.id, coachId: actor, link },
      data: { revision: { increment: 1 } },
    });
    if (lock.count !== 1) throw new CoachingError("Connection unavailable.");
  }
  return trainee.id;
}
function bounds(start: string) {
  const end = shiftDay(start, 6);
  return { gte: start, lte: end.startsWith("+") ? "9999-12-31" : end };
}
export async function readWeek(userId: string, day: string, link?: string): Promise<PlanWeek> {
  const start = weekStart(day);
  const [plans, meals, goals] = await Promise.all([
    prisma.plannedMeal.findMany({ where: { userId, day: bounds(start) }, orderBy: { id: "asc" } }),
    prisma.meal.findMany({ where: { userId, day: bounds(start) }, select: { id: true, items: true } }),
    prisma.calorieTarget.findMany({
      where: { userId, day: { lte: bounds(start).lte }, OR: [{ singleDay: false }, { day: { gte: start } }] },
      orderBy: { day: "desc" },
    }),
  ]);
  const logged = new Map(meals.map((m) => [m.id, m.items as Food[]]));
  return {
    start,
    entries: plans.map((row) => toEntry(row, logged.get(row.id), link)),
    targets: Array.from({ length: 7 }, (_, i) => targetForDay(goals, shiftDay(start, i))?.calories ?? null),
  };
}
const changed = "This meal has changed. Reload the plan before trying again.";
export async function changeWeek(
  db: DB,
  userId: string,
  day: string,
  link: string | undefined,
  change: PlanChange,
) {
  const coachLink = link ?? null;
  if (change.kind === "add") {
    let days;
    try {
      days = plannedDays(day, change.days);
    } catch {
      throw new PlanError("Choose days within the selected week.");
    }
    await db.plannedMeal.createMany({
      data: days.map((date) => ({ userId, coachLink, day: date, ...change.food })),
    });
  } else if (change.kind === "copy") {
    const start = weekStart(day);
    const next = shiftDay(start, 7);
    if (next.startsWith("+") || shiftDay(next, 6).startsWith("+"))
      throw new PlanError("Select an earlier week.");
    const rows = await db.plannedMeal.findMany({ where: { userId, day: bounds(start),...(link?{coachLink:link}:{}) } });
    if (!rows.length) throw new PlanError("Plan a meal first.");
    if (await db.plannedMeal.findFirst({ where: { userId, day: bounds(next) }, select: { id: true } }))
      throw new PlanError("Next week already has a plan. Open it to add individual meals.");
    await db.plannedMeal.createMany({
      data: rows.map(({ day, category, name, portion, calories, protein }) => ({
        userId,
        coachLink,
        day: shiftDay(day, 7),
        category,
        name,
        portion,
        calories,
        protein,
      })),
    });
  } else {
    const where = { userId, day, ...change.ref, ...(link ? { coachLink: link } : {}) };
    if (await db.meal.findFirst({ where: { userId, id: change.ref.id }, select: { id: true } }))
      throw new PlanError("Already logged. You can change logged meals in your own diary.");
    const result =
      change.kind === "remove"
        ? await db.plannedMeal.deleteMany({ where })
        : await db.plannedMeal.updateMany({
            where,
            data: { ...change.food, coachLink, revision: { increment: 1 } },
          });
    if (result.count !== 1) throw new PlanError(changed);
  }
}

// Only the owner-facing diary calls this. Matching document IDs turn concurrent
// clicks into at most one meal. Deleting a logged meal reopens its plan entry.
export async function eatPlan(
  db: DB,
  userId: string,
  day: string,
  ref: PlanRef,
  alternative?: { category: string; items: Food[]; note: string },
) {
  const where = { userId, day, id: ref.id };
  if (await db.meal.findFirst({ where, select: { id: true } })) return;
  const row = await db.plannedMeal.findFirst({ where: { ...where, revision: ref.revision } });
  if (!row) throw new PlanError(changed);
  const locked = await db.plannedMeal.updateMany({
    where: { ...where, revision: ref.revision },
    data: { revision: { increment: 1 } },
  });
  if (locked.count !== 1) throw new PlanError(changed);
  const data = alternative ?? { category: row.category, items: [planFood(row)], note: "" };
  await db.meal.create({
    data: {
      ...where,
      category: data.category,
      note: data.note,
      items: data.items.map((item) =>
        Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined)),
      ),
    },
  });
}
