import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { recordId } from "../nutrition/validate";
import { numericMetrics, type ReportFields } from "../nutrition/fields";

export class CoachingError extends Error {}
export const inviteCode = z
  .string()
  .max(48)
  .transform((s) => s.replace(/[-\s]/g, "").toUpperCase())
  .pipe(z.string().regex(/^[A-F0-9]{20}$/));
export const makeCode = () => randomBytes(10).toString("hex").toUpperCase();
export const newId = () => randomBytes(12).toString("hex");

export function displayName(person: { id: string; name: string | null }) {
  return person.name?.trim() || "Member " + person.id.slice(-6).toUpperCase();
}

export function sharedMeasurements(fields: unknown) {
  const values: ReportFields = {};
  if (!fields || typeof fields !== "object") return values;
  const source = fields as Record<string, unknown>;
  for (const { key } of numericMetrics) {
    const value = source[key];
    if (typeof value === "number" && Number.isFinite(value)) values[key] = value;
  }
  for (const key of ["bodyType", "sex"]) if (typeof source[key] === "string") values[key] = source[key];
  return values;
}

// The authenticated account is always the actor. A link is a reference, never a bearer token.
export async function requireTrainee(db: Prisma.TransactionClient, coachId: string, link: unknown) {
  if (!recordId.safeParse(link).success) throw new CoachingError("Connection unavailable.");
  const row = await db.coachingLink.findFirst({
    where: { coachId, link: link as string },
    select: {
      trainee: { select: { id: true, name: true, isActive: true } },
      link: true,
      revision: true,
      joinedAt: true,
    },
  });
  if (!row?.trainee.isActive || row.trainee.id === coachId)
    throw new CoachingError("Connection unavailable.");
  return row;
}

export async function lockTrainee(
  db: Prisma.TransactionClient,
  coachId: string,
  link: string,
  revision: number,
) {
  const row = await requireTrainee(db, coachId, link);
  // Serialize changes with disconnection, and reject duplicate or stale submissions.
  const updated = await db.coachingLink.updateMany({
    where: { coachId, traineeId: row.trainee.id, link, revision },
    data: { revision: { increment: 1 } },
  });
  if (updated.count !== 1) throw new CoachingError("This connection has changed. Refresh before saving.");
  return row.trainee.id;
}

export async function resolveInvite(db: Prisma.TransactionClient, traineeId: string, input: unknown) {
  const parsed = inviteCode.safeParse(input);
  if (!parsed.success) throw new CoachingError("Enter all 20 characters of the coach code.");
  const invite = await db.coachInvite.findFirst({
    where: { code: parsed.data },
    select: { coach: { select: { name: true, id: true, isActive: true } } },
  });
  if (!invite?.coach.isActive)
    throw new CoachingError("This code is no longer valid. Ask your coach for the current code.");
  if (invite.coach.id === traineeId)
    throw new CoachingError("That’s your own code. Enter a code from another coach.");
  return { name: displayName(invite.coach), coachId: invite.coach.id, code: parsed.data };
}

export async function joinCoach(
  db: Prisma.TransactionClient,
  traineeId: string,
  code: unknown,
  expectedName: unknown,
) {
  const coach = await resolveInvite(db, traineeId, code);
  if (coach.name !== expectedName)
    throw new CoachingError("The coach profile changed. Check the code again.");
  if (await db.coachingLink.findUnique({ where: { traineeId }, select: { link: true } }))
    throw new CoachingError("Disconnect your current coach first.");
  const claimed = await db.coachInvite.updateMany({
    where: { coachId: coach.coachId, code: coach.code },
    data: { uses: { increment: 1 } },
  });
  if (claimed.count !== 1) throw new CoachingError("The code changed. Check with your coach.");
  await db.coachingLink.create({ data: { traineeId, coachId: coach.coachId, link: newId() } });
  return coach.name;
}
