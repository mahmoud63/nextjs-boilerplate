import { completedTargets, workoutStatus } from "../src/lib/workoutStatus";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Prisma } from "@prisma/client";
import {
  inviteCode,
  makeCode,
  newId,
  resolveInvite,
  joinCoach,
  lockTrainee,
  requireTrainee,
  sharedMeasurements,
} from "../src/lib/coaching/access";
import { copyPlan, assignPlan, assignmentName } from "../src/lib/coaching/assign";
import { writeTarget } from "../src/lib/nutrition/diary";
import { targetForDay } from "../src/lib/nutrition/fields";

const coachId = newId(),
  traineeId = newId(),
  link = newId(),
  code = makeCode();
function client(obj: object) {
  return obj as Prisma.TransactionClient;
}

test("codes tolerate pasting with spaces, hyphens and lower case", () => {
  assert.equal(inviteCode.parse(" " + code.toLowerCase().match(/.{4}/g)?.join("-") + " "), code);
  assert.equal(inviteCode.safeParse("123").success, false);
  assert.equal(inviteCode.safeParse({}).success, false);
});
test("invites require a different active coach and an accurate preview", async () => {
  const coach = { id: coachId, name: "Charlie", isActive: true };
  const db = client({ coachInvite: { findFirst: () => ({ coach }) } });
  await assert.rejects(resolveInvite(db, coachId, code), /own code/);
  await assert.rejects(joinCoach(db, traineeId, code, "Taylor"), /profile changed/);
  coach.isActive = false;
  await assert.rejects(resolveInvite(db, traineeId, code), /no longer valid/);
});
test("a link cannot silently replace a coach or claim a rotated code", async () => {
  let exists = true,
    current = true;
  const created: { traineeId: string; coachId: string; link: string }[] = [];
  const db = client({
    coachInvite: {
      findFirst: () => ({ coach: { id: coachId, name: "Charlie", isActive: true } }),
      updateMany: () => ({ count: current ? 1 : 0 }),
    },
    coachingLink: {
      findUnique: () => (exists ? { link } : null),
      create: ({ data }: { data: (typeof created)[number] }) => created.push(data),
    },
  });
  await assert.rejects(joinCoach(db, traineeId, code, "Charlie"), /Disconnect/);
  exists = false;
  current = false;
  await assert.rejects(joinCoach(db, traineeId, code, "Charlie"), /code changed/);
  current = true;
  await joinCoach(db, traineeId, code, "Charlie");
  assert.equal(created.length, 1);
  assert.equal(created[0].traineeId, traineeId);
  assert.equal(created[0].coachId, coachId);
  assert.notEqual(created[0].link, link);
});
test("a current relationship and matching revision are required for coach changes", async () => {
  const trainee = { id: traineeId, isActive: true };
  let connected = true;
  const db = client({
    coachingLink: {
      findFirst: ({ where }: { where: { coachId: string; link: string } }) =>
        connected && where.coachId === coachId && where.link === link ? { trainee } : null,
      updateMany: ({ where }: { where: { revision: number } }) => {
        assert.deepEqual(where, { coachId, traineeId, link, revision: where.revision });
        return { count: where.revision === 2 ? 1 : 0 };
      },
    },
  });
  assert.equal(await lockTrainee(db, coachId, link, 2), traineeId);
  await assert.rejects(lockTrainee(db, coachId, link, 1), /changed/);
  await assert.rejects(requireTrainee(db, newId(), link), /unavailable/);
  await assert.rejects(requireTrainee(db, coachId, newId()), /unavailable/);
  trainee.isActive = false;
  await assert.rejects(lockTrainee(db, coachId, link, 2), /unavailable/);
  trainee.isActive = true;
  connected = false;
  await assert.rejects(requireTrainee(db, coachId, link), /unavailable/);
  await assert.rejects(lockTrainee(db, coachId, link, 2), /unavailable/);
});
test("InBody view only shares measurement fields", () => {
  const values = { weight: 88.4, bodyType: "Lean", fatControl: -2, leftLegMuscle: 10.2, muscleControl: 0 };
  assert.deepEqual(
    sharedMeasurements({
      ...values,
      name: "hidden",
      deviceId: "hidden",
      footer: "hidden",
      other: "notes",
      bmr: "unknown",
      bodyAge: Infinity,
    }),
    values,
  );
});

function routine() {
  const exercise = {
    id: newId(),
    userId: coachId,
    name: "Bench press",
    type: "WEIGHTS",
    sets: 4,
    reps: "6-8",
    targetMuscle: "Chest",
    rpe: "7",
    rest: "90",
    targetWeight: "30",
    notes: "Control the descent",
    imageUrl: "private",
  };
  const second = { ...exercise, id: newId(), name: "Row" };
  const day = {
    userId: coachId,
    dayName: "Upper",
    dayNumber: 1,
    isRestDay: false,
    description: "<p>Chest</p>",
    exerciseIds: [second.id, exercise.id],
    exercises: [exercise, second],
  };
  return {
    userId: coachId,
    name: "Strength",
    routineDays: [
      day,
      { ...day, dayName: "Rest", dayNumber: 2, isRestDay: true },
      { ...day, dayName: "Pull", dayNumber: 3, exerciseIds: [second.id] },
    ],
  };
}
test("a plan gets an independent copy with ordered sets, rest days and shared exercises", () => {
  const src = routine(),
    profileId = newId();
  const { days, exercises } = copyPlan(src, coachId, traineeId, profileId);
  assert.equal(exercises.length, 2);
  assert.deepEqual(
    exercises.map((ex) => ex.name),
    ["Row", "Bench press"],
  );
  assert.deepEqual(
    days[0].exerciseIds,
    exercises.map((ex) => ex.id),
  );
  assert.deepEqual(days[1].exerciseIds, []);
  assert.deepEqual(exercises[0].routineDayIds, [days[0].id, days[2].id]);
  assert.equal(exercises[0].targetWeight, "30");
  assert.ok(days.every((d) => d.routineProfileId === profileId && d.userId === traineeId));
  assert.ok(
    exercises.every(
      (e) => e.userId === traineeId && !src.routineDays[0].exerciseIds.includes(e.id) && !e.imageUrl,
    ),
  );
});
test("a routine with unavailable or foreign exercises is rejected before writing", () => {
  const src = routine();
  src.routineDays[0].exercises[0].userId = traineeId;
  assert.throws(() => copyPlan(src, coachId, traineeId, newId()), /unavailable/);
  assert.throws(() => copyPlan(routine(), newId(), traineeId, newId()), /unavailable/);
  assert.throws(
    () => copyPlan({ ...routine(), routineDays: [] }, coachId, traineeId, newId()),
    /Add an exercise/,
  );
});
test("only immediate assignments start a new cycle and deactivate the previous plan", async () => {
  let switches = 0,
    markers = 0;
  const db = client({
    routineProfile: {
      findFirst: ({ where }: { where: { userId: string } }) =>
        where.userId === coachId ? routine() : { id: "active" },
      findMany: () => [{ name: "Starter", isActive: true }],
      updateMany: () => switches++,
      create: () => ({}),
    },
    exerciseConfig: { createMany: () => ({}) },
    routineDay: { findFirst: () => null, createMany: () => ({}) },
    workoutSession: {
      create: ({ data }: { data: { userId: string; dayName: string } }) => {
        assert.equal(data.userId, traineeId);
        assert.equal(data.dayName, "SYSTEM_CYCLE_MARKER");
        markers++;
      },
    },
  });
  await assignPlan(db, coachId, traineeId, newId(), false);
  assert.equal(switches + markers, 0);
  await assignPlan(db, coachId, traineeId, newId(), true);
  assert.equal(switches, 1);
  assert.equal(markers, 1);
});
test("coach targets write to the trainee diary and one-off changes do not carry over", async () => {
  const day = "2026-12-30";
  type Rule = { day: string; userId: string; calories: number; singleDay: boolean };
  let targets: Rule[] = [];
  const db = client({
    calorieTarget: {
      upsert: ({ create }: { create: Rule }) => targets.unshift(create),
      deleteMany: ({ where }: { where: Partial<Rule> }) => {
        targets = targets.filter(
          (r) => r.userId !== where.userId || r.day !== where.day || r.singleDay !== where.singleDay,
        );
      },
    },
  });
  await writeTarget(db, traineeId, { day: "2026-12-29", calories: 2300, singleDay: false });
  await writeTarget(db, traineeId, { day, calories: 2400, singleDay: true });
  assert.equal(targetForDay(targets, day)?.calories, 2400);
  assert.equal(targetForDay(targets, "2026-12-31")?.calories, 2300);
  await writeTarget(db, traineeId, { day, calories: 2500, singleDay: false });
  assert.equal(targetForDay(targets, day)?.calories, 2500);
  assert.equal(targetForDay(targets, "2026-12-31")?.calories, 2500);
  assert.ok(targets.every((r) => r.userId === traineeId));
});

test("coaching counts completed sets and keeps explicit outcomes across routine switches", () => {
  const exercises = [
    { name: "Press", sets: 2 },
    { name: "Side plank", sets: 1 },
  ];
  const day = { dayName: "Upper", isRestDay: false, exercises };
  const plan = { activatedAt: new Date("2026-12-01"), routineDays: [day] };
  const session = {
    date: new Date("2026-12-02"),
    dayName: day.dayName,
    status: "PENDING",
    exercises: [{ exerciseName: "Press", sets: [1, 2] }],
  };
  assert.equal(workoutStatus(session, plan), "PENDING");
  session.exercises.push({ exerciseName: "Side plank", sets: [1] });
  assert.equal(workoutStatus(session, plan), "COMPLETED");
  assert.equal(workoutStatus(session, { ...plan, activatedAt: new Date("2026-12-03") }), "PENDING");
  assert.equal(workoutStatus({ ...session, status: "COMPLETED" }, null), "COMPLETED");
  session.exercises.push({ exerciseName: "SYSTEM_STATUS_SKIPPED", sets: [] });
  assert.equal(workoutStatus({ ...session, status: "COMPLETED" }, plan), "SKIPPED");
  assert.equal(completedTargets([], session.exercises), false);
});

test("repeat assignments are distinguishable from previous copies", () => {
  assert.equal(assignmentName("Strength", ["strength", "Strength (2)"]), "Strength (3)");
  assert.equal(assignmentName("Strength", ["Upper"]), "Strength");
});
