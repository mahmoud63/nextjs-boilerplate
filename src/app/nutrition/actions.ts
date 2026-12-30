"use server";

import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { revalidatePath } from "next/cache";
import { encryptKey } from "@/lib/nutrition/credentials";
import {
  daySchema,
  goalSchema,
  mealSchema,
  preferencesSchema,
  readFields,
  recordId,
} from "@/lib/nutrition/validate";
import type { BodyEntry } from "@/lib/nutrition/fields";
import { eatPlan, PlanError } from "@/lib/nutrition/planStore";
import { planRef } from "@/lib/nutrition/plans";
import { diary, writeTarget } from "@/lib/nutrition/diary";

class InputError extends Error {}
async function authenticated<T>(fn: (userId: string) => Promise<T>) {
  try {
    const user = await getCurrentUser();
    if (!user?.isActive) throw new InputError("Sign in again to continue.");
    return { ok: true as const, data: await fn(user.id) };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof InputError || error instanceof PlanError
          ? error.message
          : "Couldn’t access your data. Try again.",
    };
  }
}

export async function configureGemini(input: unknown) {
  return authenticated(async (userId) => {
    const parsed = preferencesSchema.safeParse(input);
    if (!parsed.success)
      throw new InputError("Check your key and choose two different model IDs, or turn fallback off.");
    const { key, primary, fallback } = parsed.data;
    if (key) {
      let ciphertext: string;
      try {
        ciphertext = encryptKey(userId, key);
      } catch {
        throw new InputError("The server needs TRACKER_KEY_ENCRYPTION_SECRET before it can save a key.");
      }
      const data = { ciphertext, primary, fallback };
      await prisma.geminiLink.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
        select: { userId: true },
      });
    } else {
      const changed = await prisma.geminiLink.updateMany({ where: { userId }, data: { primary, fallback } });
      if (!changed.count) throw new InputError("Enter a Google AI key first.");
    }
    revalidatePath("/settings");
    revalidatePath("/nutrition");
    return { configured: true, primary, fallback };
  });
}
export async function removeGemini() {
  return authenticated(async (userId) => {
    await prisma.geminiLink.deleteMany({ where: { userId } });
    revalidatePath("/settings");
    revalidatePath("/nutrition");
    return true;
  });
}

export async function getDiary(day: string) {
  return authenticated((userId) => diary(userId, daySchema.parse(day)));
}

export async function setTarget(input: unknown) {
  return authenticated(async (userId) => {
    const parsed = goalSchema.safeParse(input);
    if (!parsed.success) throw new InputError("Use a positive whole number of calories.");
    const { day } = parsed.data;
    await prisma.$transaction((tx) => writeTarget(tx, userId, parsed.data));
    revalidatePath("/history/stats");
    return diary(userId, day);
  });
}
export async function logPlannedMeal(day: string, ref: unknown) {
  return authenticated(async (userId) => {
    const date = daySchema.parse(day);
    const entry = planRef.parse(ref);
    await prisma.$transaction((tx) => eatPlan(tx, userId, date, entry), { timeout: 15000 });
    revalidatePath("/history/stats");
    return diary(userId, date);
  });
}
export async function saveMeal(input: unknown, replacement?: unknown) {
  return authenticated(async (userId) => {
    const parsed = mealSchema.safeParse(input);
    if (!parsed.success)
      throw new InputError("Check each food name, portion and calories. Calories must be whole numbers.");
    const { id, ...meal } = parsed.data;
    const data = {
      ...meal,
      items: meal.items.map((item) =>
        Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined)),
      ),
    };
    if (replacement !== undefined) {
      const ref = planRef.parse(replacement);
      await prisma.$transaction((tx) => eatPlan(tx, userId, meal.day, ref, meal), { timeout: 15000 });
    } else if (id) {
      const result = await prisma.meal.updateMany({ where: { id, userId, day: meal.day }, data });
      if (!result.count) throw new InputError("This meal is no longer available.");
    } else await prisma.meal.create({ data: { ...data, userId } });
    revalidatePath("/history/stats");
    return diary(userId, meal.day);
  });
}
export async function removeMeal(id: string, day: string) {
  return authenticated(async (userId) => {
    await prisma.meal.deleteMany({ where: { userId, id: recordId.parse(id), day: daySchema.parse(day) } });
    revalidatePath("/history/stats");
    return diary(userId, day);
  });
}

export async function saveReport(input: unknown, id?: string) {
  return authenticated(async (userId) => {
    let fields;
    try {
      fields = readFields(input);
    } catch (error) {
      throw new InputError(error instanceof Error ? error.message : "Check the measurements.");
    }
    const measuredAt = String(fields.measuredAt);
    if (id !== undefined) recordId.parse(id);
    if (
      await prisma.bodyReport.findFirst({
        where: { userId, measuredAt, ...(id ? { id: { not: id } } : {}) },
        select: { id: true },
      })
    )
      throw new InputError("A report exists for this time. Edit it or check the date.");
    const data = { fields, measuredAt };
    const saved = id
      ? await prisma.bodyReport.update({ where: { userId, id }, data, select: { id: true } })
      : await prisma.bodyReport.create({ data: { userId, ...data }, select: { id: true } });
    revalidatePath("/nutrition");
    revalidatePath("/history/stats");
    return { ...data, id: saved.id } satisfies BodyEntry;
  });
}
export async function removeReport(id: string) {
  return authenticated(async (userId) => {
    revalidatePath("/history/stats");
    await prisma.bodyReport.deleteMany({ where: { userId, id: recordId.parse(id) } });
    revalidatePath("/nutrition");
    return true;
  });
}
