import type { Prisma } from "@prisma/client";
import { toEntry } from "./planStore";
import prisma from "../db";
import { shiftDay, targetForDay, sumCalories, type Food, type Diary } from "./fields";

export async function diary(userId: string, day: string): Promise<Diary> {
  const since = shiftDay(day, -6);
  const [targets, entries, plans] = await Promise.all([
    prisma.calorieTarget.findMany({
      where: { userId, day: { lte: day }, OR: [{ singleDay: false }, { day: { gte: since } }] },
      orderBy: { day: "desc" },
    }),
    prisma.meal.findMany({
      where: { userId, day: { gte: since, lte: day } },
      orderBy: { createdAt: "asc" },
      select: { id: true, day: true, category: true, items: true, note: true },
    }),
    prisma.plannedMeal.findMany({ where: { userId, day }, orderBy: { id: "asc" } }),
  ]);
  const meals = entries.map((entry) => ({ ...entry, items: entry.items as Food[] }));
  const active = targetForDay(targets, day);
  return {
    planned: plans.map((p) => toEntry(p, meals.find((m) => m.id === p.id)?.items)),
    target: active?.calories ?? null,
    singleDay: active?.singleDay ?? false,
    meals: meals.filter((m) => m.day === day),
    days: Array.from({ length: 7 }, (_, i) => {
      const date = shiftDay(since, i);
      const matches = meals.filter((m) => m.day === date);
      return {
        day: date,
        target: targetForDay(targets, date)?.calories ?? null,
        count: matches.length,
        total: sumCalories(matches.flatMap((m) => m.items)),
      };
    }),
  };
}

export async function writeTarget(
  db: Prisma.TransactionClient,
  userId: string,
  { day, calories, singleDay }: { day: string; calories: number; singleDay: boolean },
) {
  const id = userId + "-" + day + (singleDay ? "-once" : "-daily");
  await db.calorieTarget.upsert({
    where: { id },
    create: { id, userId, day, calories, singleDay },
    update: { calories },
  });
  if (!singleDay) await db.calorieTarget.deleteMany({ where: { userId, day, singleDay: true } });
}
