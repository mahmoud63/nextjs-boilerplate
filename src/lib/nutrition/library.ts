import { z } from "zod";
import { daySchema, recordId } from "./validate";
import { menu, planRef, weekStart } from "./plans";
import { shiftDay } from "./fields";

export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const item = menu.extend({ weekday: z.number().int().min(0).max(6) });
export const templateInput = z
  .object({
    name: z.string().trim().min(1).max(120),
    weekly: z.boolean(),
    items: z.array(item).min(1).max(70),
  })
  .refine(
    (t) => t.weekly || (t.items.length === 1 && t.items[0].weekday === 0 && t.name === t.items[0].name),
  );
export type LibraryFood = z.infer<typeof item>;
export type TemplateInput = z.infer<typeof templateInput>;
export type MealTemplate = TemplateInput & z.infer<typeof planRef>;
export const libraryCommand = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("save"), value: templateInput, ref: planRef.optional() }),
  z.object({ kind: z.literal("remove"), ref: planRef }),
  z.object({
    kind: z.literal("assign"),
    ref: planRef,
    link: recordId,
    day: daySchema,
    repeat: z.array(daySchema).max(6).default([]),
  }),
]);
export type LibraryCommand = z.infer<typeof libraryCommand>;
export function datedMeals(template: TemplateInput, day: string, repeat: string[]) {
  const start = weekStart(day);
  if (template.weekly) {
    if (repeat.length) return [];
    return template.items.map(({ weekday, ...meal }) => ({ ...meal, day: shiftDay(start, weekday) }));
  }
  const meal = menu.parse(template.items[0]);
  const dates = [...new Set([day, ...repeat])];
  if (dates.some((date) => weekStart(date) !== start)) return [];
  return dates.map((date) => ({ ...meal, day: date }));
}
