"use server";

import { getCurrentUser } from "@/app/actions";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { CoachingError } from "@/lib/coaching/access";
import { changeWeek, plannerOwner, PlanError, readWeek } from "@/lib/nutrition/planStore";
import { planRequest, planChange } from "@/lib/nutrition/plans";

export async function mealWeek(request: unknown, change?: unknown) {
  try {
    const account = await getCurrentUser();
    if (!account?.isActive) throw new PlanError("Sign in to plan meals.");
    const parsed = planRequest.safeParse(request);
    if (!parsed.success) throw new PlanError("Choose a valid date and account.");
    const { day, link } = parsed.data;
    if (change !== undefined) {
      const result = planChange.safeParse(change);
      if (!result.success) throw new PlanError("Check the meal name, calories and days.");
      await prisma.$transaction(
        async (tx) => {
          const userId = await plannerOwner(tx, account.id, link, true);
          await changeWeek(tx, userId, day, link, result.data);
        },
        { timeout: 20000 },
      );
      revalidatePath("/nutrition");
      if(link)revalidatePath("/coaching", "layout");
    }
    const userId = await plannerOwner(prisma, account.id, link);
    return { ok: true as const, data: await readWeek(userId, day, link) };
  } catch (e) {
    return {
      ok: false as const,
      error:
        e instanceof PlanError || e instanceof CoachingError
          ? e.message
          : "Couldn’t confirm the plan. Reload before trying again.",
    };
  }
}
