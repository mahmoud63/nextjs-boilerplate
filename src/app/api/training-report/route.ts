import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { decryptKey } from "@/lib/nutrition/credentials";
import { modelSchema } from "@/lib/nutrition/validate";
import { generateReview, requestSchema } from "@/lib/training/report";
import { loadSnapshot } from "@/lib/training/store";
import { revalidatePath } from "next/cache";
export const maxDuration = 110;

function respond(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (
      !origin ||
      new URL(origin).host !== request.headers.get("host") ||
      request.headers.get("x-training-report") !== "1"
    )
      return respond({ error: "Open Training report in the app." }, 403);
    const user = await getCurrentUser();
    if (!user?.isActive) return respond({ error: "Sign in again to generate a report." }, 401);
    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success || (parsed.data.model && !modelSchema.safeParse(parsed.data.model).success))
      return respond({ error: "Check your report settings." }, 400);
    const { weeks, goal, signature, model } = parsed.data;
    const userId = user.id;
    const saved = await prisma.geminiLink.findUnique({ where: { userId } });
    if (!saved) return respond({ error: "Add a Gemini key in Settings first." }, 409);
    const source = await loadSnapshot(userId, weeks);
    if (!source.snapshot.exercises.length)
      return respond({ error: "Log a set before generating a report." }, 400);
    if (signature !== source.signature)
      return respond(
        { error: "Your workouts have changed. Refresh the report page to review the latest sets." },
        409,
      );
    let key: string;
    try {
      key = decryptKey(userId, saved.ciphertext);
    } catch {
      return respond({ error: "Save your Gemini key again in Settings." }, 409);
    }
    const result = await generateReview(
      source.snapshot,
      goal,
      signature,
      key,
      model ? [model] : [saved.primary, saved.fallback],
    );
    if (!result.ok) return respond({ error: result.error, attempted: result.attempted }, 422);
    const generatedAt = new Date();
    const values = { generatedAt, model: result.model, data: result.data };
    await prisma.trainingReview.upsert({
      where: { userId },
      create: { userId, ...values },
      update: values,
      select: { userId: true },
    });
    revalidatePath("/history/report");
    revalidatePath("/exercise/[id]", "page");
    return respond({
      review: { ...result.data, generatedAt: generatedAt.toISOString(), model: result.model },
      attempted: result.attempted,
    });
  } catch {
    return respond({ error: "Couldn’t create or save your report. Try again." }, 500);
  }
}
