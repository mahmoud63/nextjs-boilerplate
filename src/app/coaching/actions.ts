"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { goalSchema, recordId } from "@/lib/nutrition/validate";
import { writeTarget } from "@/lib/nutrition/diary";
import {
  CoachingError,
  inviteCode,
  joinCoach,
  lockTrainee,
  makeCode,
  resolveInvite,
} from "@/lib/coaching/access";
import { assignPlan } from "@/lib/coaching/assign";

async function run<T>(work: (actor: string) => Promise<T>, refresh = true) {
  try {
    const user = await getCurrentUser();
    if (!user?.isActive) throw new CoachingError("Sign in to an active account first.");
    const data = await work(user.id);
    if (refresh) revalidatePath("/coaching", "layout");
    return { ok: true as const, data };
  } catch (e) {
    return {
      ok: false as const,
      error:
        e instanceof CoachingError
          ? e.message
          : e instanceof z.ZodError
            ? "Check the details and try again."
            : "Couldn’t complete the request. Refresh and try again.",
    };
  }
}

export async function changeCode(previous: string | null, disable = false) {
  return run(async (coachId) => {
    const code = makeCode();
    if (previous === null && !disable) await prisma.coachInvite.create({ data: { coachId, code } });
    else {
      const where = { coachId, code: inviteCode.parse(previous) };
      const result = disable
        ? await prisma.coachInvite.deleteMany({ where })
        : await prisma.coachInvite.updateMany({ where, data: { code, uses: 0 } });
      if (!result.count) throw new CoachingError("That code has changed. Refresh to see your current code.");
    }
    return disable
      ? "Invites are off. Your existing connections stay active."
      : "Your code is ready to share.";
  });
}

export async function checkCode(input: string) {
  return run(async (traineeId) => {
    const { name, code } = await resolveInvite(prisma, traineeId, input);
    return { name, code };
  }, false);
}

export async function connectCoach(input: { code: string; name: string; consent: boolean }) {
  return run(async (traineeId) => {
    if (input?.consent !== true) throw new CoachingError("Review the sharing permissions first.");
    const name = await prisma.$transaction((tx) => joinCoach(tx, traineeId, input.code, input.name), {
      timeout: 15000,
    });
    return "Connected to " + name + ".";
  });
}

export async function disconnect(link: string) {
  return run(async (actor) => {
    const result = await prisma.coachingLink.deleteMany({
      where: { link: recordId.parse(link), OR: [{ traineeId: actor }, { coachId: actor }] },
    });
    if (!result.count) throw new CoachingError("This connection is unavailable.");
    return "Disconnected. The trainee keeps their routines and targets.";
  });
}

const connection = z.object({ link: recordId, revision: z.number().int().nonnegative() });

export async function coachCalories(input: unknown) {
  return run(async (actor) => {
    const { link, revision, ...goal } = connection.extend(goalSchema.shape).parse(input);
    await prisma.$transaction(
      async (tx) => {
        const traineeId = await lockTrainee(tx, actor, link, revision);
        await writeTarget(tx, traineeId, goal);
        await tx.coachingLink.update({
          where: { traineeId },
          data: { lastGoal: goal.calories, goalOnce: goal.singleDay, goalDay: goal.day },
        });
      },
      { timeout: 15000 },
    );
    revalidatePath("/nutrition");
    return "Saved " + goal.calories + " kcal " + (goal.singleDay ? "for " : "from ") + goal.day + ".";
  });
}

export async function assignRoutine(input: unknown) {
  return run(async (actor) => {
    const { link, revision, sourceId, activate } = connection
      .extend({ sourceId: recordId, activate: z.boolean() })
      .parse(input);
    const name = await prisma.$transaction(
      async (tx) => {
        const traineeId = await lockTrainee(tx, actor, link, revision);
        const { id, name } = await assignPlan(tx, actor, traineeId, sourceId, activate);
        await tx.coachingLink.update({ where: { traineeId }, data: { lastPlan: name, lastPlanId: id } });
        return name;
      },
      { timeout: 20000 },
    );
    revalidatePath("/");
    revalidatePath("/routines");
    return name + (activate ? " is now active." : " was added to the trainee’s library.");
  });
}
