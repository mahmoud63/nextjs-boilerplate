import { z } from "zod";

const responseSchema = z.object({
  steps: z.array(
    z
      .object({
        type: z.string(),
        content: z.unknown().optional(),
      })
      .passthrough(),
  ),
});
export class Rejected extends Error {}
class Retry extends Error {}

export function modelOutput(body: unknown): unknown {
  const steps = responseSchema.parse(body).steps;
  const content = steps.filter((s) => s.type === "model_output").at(-1)?.content;
  const output = z
    .array(z.object({ type: z.string(), text: z.string().optional() }))
    .parse(content)
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
  if (!output) throw new Retry("No readable response.");
  return JSON.parse(output);
}

// Both the photo scanner and the training report use stateless interactions.
export async function generateJson<T>(
  key: string,
  models: string[],
  request: { input: unknown; schema: object; parse: (body: unknown) => T; invalid: string },
) {
  const attempted: string[] = [];
  let message = "";
  for (const model of new Set(models.filter(Boolean))) {
    attempted.push(model);
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(45000),
        headers: { "Content-Type": "application/json", "x-goog-api-key": key, "Api-Revision": "2026-05-20" },
        body: JSON.stringify({
          model,
          store: false,
          input: request.input,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: request.schema,
          },
        }),
      });
      if (response.status === 401) throw new Rejected("Google rejected the key. Update it in Settings.");
      if (response.status === 429)
        throw new Retry("Gemini quota reached. Try later or choose another model.");
      if (response.status === 404) throw new Retry("This model is unavailable. Choose another model.");
      if (response.status === 403 || response.status === 400)
        throw new Retry("Google declined this request. Check your key and model access.");
      if (!response.ok) throw new Retry("Gemini is unavailable. Try again.");
      return { ok: true as const, model, attempted, data: request.parse(await response.json()) };
    } catch (error) {
      if (error instanceof Rejected) return { ok: false as const, error: error.message, attempted };
      if (error instanceof Retry) message = error.message;
      else if (error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError"))
        message = "Couldn’t reach Gemini. Retry or change models.";
      else message = request.invalid;
    }
  }
  return { ok: false as const, error: message, attempted };
}
