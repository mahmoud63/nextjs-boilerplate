import type { Prisma } from "@prisma/client";
import { PlanError, plannerOwner } from "./planStore";
import { datedMeals, templateInput, type LibraryCommand, type MealTemplate } from "./library";
import { daySchema } from "./validate";
import { type MealInput } from "./plans";

type DB = Prisma.TransactionClient;
const fields = { name: true, weekly: true, items: true, revision: true, id: true } as const;
const changed = "This library item has changed. Refresh the library and try again.";
export async function loadLibrary(db: DB, ownerId: string): Promise<MealTemplate[]> {
  const rows = await db.mealTemplate.findMany({
    where: { ownerId },
    orderBy: { name: "asc" },
    select: fields,
  });
  return rows.map((row) => ({ ...templateInput.parse(row), id: row.id, revision: row.revision }));
}

function identity(row: Omit<MealInput, "category"> & { category: string; day: string }) {
  return JSON.stringify([
    row.day,
    row.category,
    row.name.trim().toLowerCase(),
    row.portion.trim().toLowerCase(),
    row.calories,
    row.protein ?? null,
  ]);
}

export async function writeLibrary(tx: DB, ownerId: string, command: LibraryCommand) {
  const where = { ownerId, ...command.ref };
  if (command.kind === "save") {
    if (!command.ref) {
      await tx.mealTemplate.create({ data: { ownerId, ...command.value }, select: { id: true } });
    } else {
      const { items, ...data } = command.value;
      const result = await tx.mealTemplate.updateMany({
        where,
        data: { ...data, items: { set: items }, revision: { increment: 1 } },
      });
      if (result.count !== 1) throw new PlanError(changed);
    }
    return { message: "Saved to your private library." };
  }
  if (command.kind === "remove") {
    const result = await tx.mealTemplate.deleteMany({ where });
    if (result.count !== 1) throw new PlanError(changed);
    return { message: "Removed from the library. Assigned meals are unchanged." };
  }
  // Recheck both the source and the destination inside the same transaction.
  const { day, link, repeat } = command;
  if (!link) throw new PlanError("Select a trainee first.");
  const userId = await plannerOwner(tx, ownerId, link, true);
  const stored = await tx.mealTemplate.findFirst({ where, select: fields });
  if (!stored) throw new PlanError(changed);
  const meals = datedMeals(templateInput.parse(stored), day, repeat);
  if (!meals.length || meals.some((m) => !daySchema.safeParse(m.day).success))
    throw new PlanError("Choose days in a single valid week.");
  const dates = meals.map((m) => m.day).sort();
  const existing = await tx.plannedMeal.findMany({
    where: { userId, day: { gte: dates[0], lte: dates[dates.length - 1] } },
  });
  const seen = new Set(existing.map(identity));
  const copies = meals.filter((m) => {
    const key = identity(m);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!copies.length)
    throw new PlanError("These meals are already in the selected plan. Choose another date or trainee.");
  await tx.plannedMeal.createMany({ data: copies.map((meal) => ({ ...meal, userId, coachLink: link })) });
  const focusDay = copies.some((m) => m.day === day) ? day : copies.map((m) => m.day).sort()[0];
  return {
    focusDay,
    message:
      (copies.length === 1 ? "1 meal added" : copies.length + " meals added") +
      (copies.length < meals.length ? " · " + (meals.length - copies.length) + " duplicates skipped" : ""),
  };
}
