import { getCurrentUser } from "@/app/actions";
import { decryptKey } from "@/lib/nutrition/credentials";
import { extract } from "@/lib/nutrition/gemini";
import { modelSchema } from "@/lib/nutrition/validate";
import prisma from "@/lib/db";

export const maxDuration = 110;
const limit = 4 * 1024 * 1024;
function fail(error: string, status = 400) {
  return Response.json({ ok: false, error }, { status, headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (
      !origin ||
      new URL(origin).host !== request.headers.get("host") ||
      request.headers.get("x-tracker-scan") !== "1"
    )
      return fail("Open Nutrition in this app to scan.", 403);
    const user = await getCurrentUser();
    if (!user?.isActive) return fail("Sign in again to scan.", 401);
    const kind = request.headers.get("x-scan-kind");
    if (kind !== "meal" && kind !== "report") return fail("Choose a meal or body report.");
    const model = request.headers.get("x-scan-model");
    if (model && !modelSchema.safeParse(model).success) return fail("Invalid Gemini model.");
    const size = Number(request.headers.get("content-length"));
    if (size < 1 || size > limit || !Number.isInteger(size)) return fail("Choose a photo under 4 MB.", 413);
    if (request.headers.get("content-type") !== "image/jpeg") return fail("Unsupported image.");
    const saved = await prisma.geminiLink.findUnique({ where: { userId: user.id } });
    if (!saved) return fail("Add your Google AI key in Settings first.", 409);
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length !== size || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
      return fail("Invalid photo.");
    let key: string;
    try {
      key = decryptKey(user.id, saved.ciphertext);
    } catch {
      return fail("Save your Google AI key again in Settings.", 409);
    }
    const result = await extract(
      kind,
      { mime_type: "image/jpeg", data: bytes.toString("base64") },
      key,
      model ? [model] : [saved.primary, saved.fallback],
    );
    return Response.json(result, {
      status: result.ok ? 200 : 422,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return fail("Couldn’t process this image. Please retry.", 500);
  }
}
