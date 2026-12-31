"use server";
import { getCurrentUser } from "@/app/actions";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { CoachingError } from "@/lib/coaching/access";
import { PlanError } from "@/lib/nutrition/planStore";
import { libraryCommand } from "@/lib/nutrition/library";
import { writeLibrary } from "@/lib/nutrition/libraryStore";

export async function updateLibrary(input: unknown) {
  try {
    const coach = await getCurrentUser();
    if (!coach?.isActive) throw new PlanError("Sign in again to open your library.");
    const parsed = libraryCommand.safeParse(input);
    if (!parsed.success) throw new PlanError("Check the meal details, trainee and date.");
    const result = await prisma.$transaction((tx) => writeLibrary(tx, coach.id, parsed.data), {
      timeout: 20000,
    });
    revalidatePath("/coaching/meals");
    if (parsed.data.kind === "assign") {
      revalidatePath("/nutrition");
      revalidatePath("/coaching/[link]", "page");
    }
    return { ok: true as const, ...result };
  } catch (e) {
    return {
      ok: false as const,
      error:
        e instanceof CoachingError || e instanceof PlanError
          ? e.message
          : "Couldn’t confirm the change. Refresh the page to check your plan.",
    };
  }
}
