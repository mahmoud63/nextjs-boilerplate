import { z } from "zod";
import { categories, metrics, numericMetrics, type ReportFields } from "./fields";

export const daySchema = z.iso.date().refine((day) => day >= "1900-01-01" && day <= "9999-12-31");
export const recordId = z.string().regex(/^[0-9a-f]{24}$/);
export const modelSchema = z.string().regex(/^gemini-[a-z0-9][a-z0-9._-]{1,70}$/);
const macro = z
  .number()
  .min(0)
  .max(10000)
  .nullish()
  .transform((v) => v ?? undefined);
export const foodList = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(120),
      portion: z.string().trim().max(120).default(""),
      calories: z.number().int().min(0).max(50000),
      protein: macro,
      carbs: macro,
      fat: macro,
    }),
  )
  .min(1)
  .max(30);
export const mealSchema = z.object({
  day: daySchema,
  category: z.enum(categories),
  items: foodList,
  note: z.string().trim().max(1200).default(""),
  id: recordId.optional(),
});
export const goalSchema = z.object({
  day: daySchema,
  calories: z.number().int().positive().max(50000),
  singleDay: z.boolean(),
});
export const preferencesSchema = z
  .object({
    key: z
      .string()
      .trim()
      .max(512)
      .refine((k) => !k || /^[A-Za-z0-9_.-]{16,512}$/.test(k)),
    primary: modelSchema,
    fallback: z.union([modelSchema, z.literal("")]),
  })
  .refine((data) => data.primary !== data.fallback);

export const stamp = z.iso
  .datetime({ local: true })
  .refine((d) => !d.endsWith("Z") && d.length <= 19 && daySchema.safeParse(d.slice(0, 10)).success);

export function readFields(input: unknown, partial = false): ReportFields {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid report.");
  const source = input as Record<string, unknown>;
  const result: ReportFields = {};
  for (const m of metrics) {
    const v = source[m.key];
    if (v == null || (typeof v === "string" && !v.trim())) continue;
    if (m.text) {
      if (
        typeof v === "string" &&
        v.length <= (m.long ? 4000 : 250) &&
        (m.key !== "measuredAt" || stamp.safeParse(v).success)
      )
        result[m.key] = m.key === "measuredAt" && v.length === 16 ? v + ":00" : v.trim();
      else if (!partial) throw new Error("Check " + m.label + ".");
    } else {
      const n = typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : v;
      if (
        typeof n === "number" &&
        Number.isFinite(n) &&
        n >= (m.signed ? -2000 : 0) &&
        n <= 100000 &&
        (!(m.key === "weight" || m.key === "height") || n > 0) &&
        (m.key !== "fatRatio" || n <= 100)
      )
        result[m.key] = n;
      else if (!partial) throw new Error("Check " + m.label + ".");
    }
  }
  if (
    !numericMetrics.some(
      (m) => !/(Min|Max)$/.test(m.key) && m.key !== "age" && m.key !== "height" && result[m.key] != null,
    )
  )
    throw new Error("Add at least one body measurement.");
  if (!partial && !result.measuredAt) throw new Error("Enter the measurement date and time.");
  return result;
}
