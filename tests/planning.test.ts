import { test } from "node:test";
import assert from "node:assert/strict";
import type { Prisma, PlannedMeal } from "@prisma/client";
import { coachTree } from "../src/lib/coachTree";
import { planChange, plannedDays, weekStart } from "../src/lib/nutrition/plans";
import { changeWeek, plannerOwner, eatPlan, toEntry } from "../src/lib/nutrition/planStore";
import { progress, trainingSessions, estimateMax } from "../src/lib/progress";

const day = "2026-12-30",
  coach = "a".repeat(24),
  trainee = "b".repeat(24),
  link = "c".repeat(24);
const food = { category: "Lunch", name: "Rice bowl", portion: "1 bowl", calories: 540, protein: null };
const row: PlannedMeal = { ...food, userId: trainee, day, coachLink: link, id: "e".repeat(24), revision: 0 };
const ref = { id: row.id, revision: 0 };
type DB = Prisma.TransactionClient;
test("meal plans require whole positive calories and a single Monday–Sunday week", () => {
  const add = { kind: "add", days: [day], food };
  assert.ok(planChange.safeParse(add).success);
  for (const calories of [0, -1, 10.5, null, undefined, 50001])
    assert.equal(planChange.safeParse({ ...add, food: { ...food, calories } }).success, false);
  assert.equal(weekStart("2027-01-03"), "2026-12-28");
  assert.deepEqual(plannedDays(day, [day, day, "2027-01-03"]), [day, "2027-01-03"]);
  assert.throws(() => plannedDays(day, [day, "2027-01-04"]));
  assert.throws(() => plannedDays(day, ["2027-01-01"]));
});
test("only the linked active coach can write for another person", async () => {
  let active = true,
    connected = true;
  const db = {
    coachingLink: {
      findFirst: ({ where }: { where: { link: string; coachId: string } }) =>
        where.link === link && where.coachId === coach
          ? { trainee: { id: trainee, isActive: active } }
          : null,
      updateMany: () => ({ count: connected ? 1 : 0 }),
    },
  } as unknown as DB;
  assert.equal(await plannerOwner(db, trainee), trainee);
  assert.equal(await plannerOwner(db, coach, link, true), trainee);
  await assert.rejects(plannerOwner(db, "another", link, true));
  await assert.rejects(plannerOwner(db, coach, coach));
  active = false;
  await assert.rejects(plannerOwner(db, coach, link));
  active = true;
  connected = false;
  await assert.rejects(plannerOwner(db, coach, link, true));
  assert.equal(toEntry(row, undefined, link).canEdit, true);
  assert.equal(toEntry({ ...row, coachLink: null }, undefined, link).canEdit, false);
  assert.equal(
    toEntry(row, [{ name: row.name, calories: row.calories, portion: row.portion }]).canEdit,
    false,
  );
});
test("a plan becomes one diary entry, deletion reopens it, and a swap logs only the replacement", async () => {
  let revision = 0;
  type Where = { id: string; day: string; revision?: number; userId: string };
  const matches = (w: Where) => w.id === row.id && w.day === day && w.userId === trainee;
  const meals: { items: { calories: number }[] }[] = [];
  const db = {
    plannedMeal: {
      findFirst: ({ where: w }: { where: Where }) => (matches(w) && w.revision === revision ? row : null),
      updateMany: () => {
        revision++;
        return { count: 1 };
      },
    },
    meal: {
      findFirst: ({ where: w }: { where: Where }) => (matches(w) ? meals[0] : null),
      create: ({ data }: { data: (typeof meals)[number] }) => meals.push(data),
    },
  } as unknown as DB;
  await assert.rejects(eatPlan(db, coach, day, ref));
  await assert.rejects(eatPlan(db, trainee, "2026-12-31", ref));
  await eatPlan(db, trainee, day, ref);
  await eatPlan(db, trainee, day, ref);
  assert.equal(meals.length, 1);
  assert.equal(meals[0].items[0].calories, 540);
  await assert.rejects(changeWeek(db, trainee, day, link, { kind: "remove", ref }));
  meals.pop();
  await assert.rejects(eatPlan(db, trainee, day, ref));
  await eatPlan(
    db,
    trainee,
    day,
    { ...ref, revision: 1 },
    { category: "Lunch", note: "", items: [{ name: "Salad", portion: "1", calories: 290 }] },
  );
  assert.deepEqual(meals[0].items, [{ name: "Salad", portion: "1", calories: 290 }]);
});
test("the planner distinguishes a swap from the original without changing planned calories", () => {
  const meal = toEntry(row, [{ name: "Soup", calories: 310, portion: "1 bowl" }]);
  assert.equal(meal.logged, true);
  assert.deepEqual(meal.actual, { name: "Soup", calories: 310 });
  assert.equal(meal.calories, 540);
  assert.equal(toEntry(row, [{ name: row.name, portion: row.portion, calories: 540 }]).actual, undefined);
});
test("copy shifts the plan seven days and refuses to overwrite an existing week", async () => {
  let saved: unknown;
  const db = {
    plannedMeal: {
      findMany: () => [row],
      findFirst: () => saved,
      createMany: ({ data }: { data: unknown }) => {
        saved = data;
      },
    },
  } as unknown as DB;
  await changeWeek(db, trainee, day, link, { kind: "copy" });
  assert.deepEqual(saved, [{ ...food, userId: trainee, day: "2027-01-06", coachLink: link }]);
  await assert.rejects(changeWeek(db, trainee, day, link, { kind: "copy" }), /already/);
});
test("the admin tree groups coaches first, collapses nested teams and never loses an orphan or a cycle", () => {
  const make = (id: string, parent?: string) => ({
    id,
    email: id + "@example.org",
    name: id,
    coachLink: parent ? { coachId: parent } : null,
  });
  const users = [make("Alex", "Missing"), make("Sam", "Toni"), make("Toni", "Zed"), make("Zed")];
  assert.deepEqual(
    coachTree(users).map((r) => [r.user.name, r.depth]),
    [
      ["Zed", 0],
      ["Toni", 1],
      ["Sam", 2],
      ["Alex", 0],
    ],
  );
  assert.deepEqual(
    coachTree(users, new Set(["Zed"])).map((r) => r.user.name),
    ["Zed", "Alex"],
  );
  const cycle = coachTree([make("a", "b"), make("b", "a"), make("c", "a")]);
  assert.equal(new Set(cycle.map((r) => r.user.id)).size, 3);
  assert.equal(cycle.filter((r) => r.circular).length, 1);
});
test("strength uses logged weighted sets, filters explicit skips and ignores high reps only for max estimates", () => {
  const date = new Date(day + "T08:00:00");
  const workout = {
    date,
    status: "PENDING",
    dayName: "Upper",
    exercises: [
      {
        exerciseName: "Bench",
        sets: [
          { weight: 60, reps: 5 },
          { weight: 40, reps: 12 },
        ],
      },
      { exerciseName: "Pull-up", sets: [{ weight: 80, reps: 4 }] },
      { exerciseName: "Run", sets: [{ weight: 10, reps: 20, duration: 12 }] },
    ],
  };
  const sessions = trainingSessions(
    [
      workout,
      { ...workout, dayName: "SYSTEM_CYCLE_MARKER" },
      { ...workout, exercises: [...workout.exercises, { exerciseName: "SYSTEM_STATUS_SKIPPED", sets: [] }] },
    ],
    [{ name: "pull-up", type: "BODYWEIGHT" }],
  );
  const p = progress({ sessions, meals: [], weights: [], targets: [], scans: [] }, day, 4, "Bench");
  assert.equal(p.workouts, 1);
  assert.equal(p.sets, 2);
  assert.equal(p.load, 780);
  assert.equal(p.max, 70);
  assert.equal(estimateMax({ weight: 60, reps: 1 }), 60);
  assert.equal(estimateMax({ weight: 60, reps: 11 }), null);
  assert.equal(p.strengthDelta, null);
  assert.equal(p.average, null);
});
test("daily totals and weekly weights ignore gaps, respect overrides and prefer the last manual weight", () => {
  const prev = "2026-12-23";
  const p = progress(
    {
      sessions: [{ date: new Date(day + "T11:00"), lifts: [] }],
      meals: [
        { day, calories: 700 },
        { day, calories: 1200 },
        { day: prev, calories: 2200 },
        { day: "2027-01-01", calories: 2000 },
      ],
      weights: [
        { date: new Date(day + "T09:00"), weight: 81 },
        { date: new Date(day + "T07:00"), weight: 85 },
      ],
      scans: [
        { day, weight: 83 },
        { day: prev, weight: 84 },
        { day: "2026-12-29", weight: 79 },
      ],
      targets: [
        { day: prev, singleDay: false, calories: 2000 },
        { day, singleDay: true, calories: 1900 },
      ],
    },
    day,
    4,
    "",
  );
  assert.equal(p.lastWeight, 80);
  assert.equal(p.weighIns, 3);
  assert.equal(p.weightDelta, -4);
  assert.equal(p.weeks[0].weight, null);
  assert.equal(p.logged, 2);
  assert.equal(p.average, 2050);
  assert.equal(p.trainingKcal, 1900);
  assert.equal(p.otherKcal, 2200);
  assert.equal(p.gap, 100);
});
