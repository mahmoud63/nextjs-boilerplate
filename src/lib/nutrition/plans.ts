import { z } from "zod";
import { categories, shiftDay, type Food } from "./fields";
import { daySchema, recordId } from "./validate";

export function weekStart(day: string) {
  const dow = new Date(day + "T12:00:00Z").getUTCDay();
  return shiftDay(day, -((dow + 6) % 7));
}
export const planRef = z.object({ id: recordId, revision: z.number().int().nonnegative() });
export type PlanRef = z.infer<typeof planRef>;
export type PlanEntry = PlanRef &
  Food & {
    category: string;
    day: string;
    fromCoach: boolean;
    assignedHere: boolean;
    canEdit: boolean;
    logged: boolean;
    actual?: { name: string; calories: number };
  };
export type PlanWeek = { start: string; entries: PlanEntry[]; targets: (number | null)[] };
export type PlannerPerson = { link: string; name: string };
export const planRequest = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("personal"), day: daySchema, link: z.never().optional() }),
  z.object({ scope: z.literal("trainee"), day: daySchema, link: recordId }),
]);
export const menu = z.object({
  category: z.enum(categories),
  name: z.string().trim().min(1).max(120),
  portion: z.string().trim().max(120),
  calories: z.number().int().min(1).max(50000),
  protein: z.number().min(0).max(10000).nullable(),
});
export type MealInput = z.infer<typeof menu>;
export const planChange = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("add"), food: menu, days: z.array(daySchema).min(1).max(7) }),
  z.object({ kind: z.literal("edit"), food: menu, ref: planRef }),
  z.object({ kind: z.literal("remove"), ref: planRef }),
  z.object({ kind: z.literal("copy") }),
]);
export type PlanChange = z.infer<typeof planChange>;
export function plannedDays(day: string, days: string[]) {
  const start = weekStart(day);
  if (!days.includes(day) || days.some((d) => weekStart(d) !== start)) throw new Error("Invalid week");
  return [...new Set(days)];
}
export function planFood(entry: {
  name: string;
  calories: number;
  portion: string;
  protein: number | null;
}): Food {
  const { name, portion, calories, protein } = entry;
  return { name, portion, calories, ...(protein == null ? {} : { protein }) };
}
