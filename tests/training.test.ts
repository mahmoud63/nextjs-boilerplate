import test from "node:test";
import assert from "node:assert/strict";
import { buildSnapshot, muscleCoverage, type Config } from "../src/lib/training/analysis";
import { validateReview, generateReview, requestSchema } from "../src/lib/training/report";
const now = new Date("2026-05-21T10:00:00Z");
const plan: Config = {
  name: "Bench press",
  targetMuscle: "Chest",
  type: "WEIGHTS",
  sets: 2,
  reps: "8-10",
  active: true,
};
function log(days: number, reps = [10, 10], loads = [60, 60]) {
  return {
    exerciseName: plan.name,
    date: new Date(+now - days * 86400000),
    sets: reps.map((r, i) => ({ setNumber: i + 1, weight: loads[i], reps: r })),
  };
}
const input = buildSnapshot([log(8), log(1)], [plan], 8, now);
const choice = (logs: ReturnType<typeof log>[], config = plan) =>
  buildSnapshot(logs, [config], 8, now).exercises[0].choices;
const item = { ref: 1, decision: "increase", cue: "Keep the same tempo." };
const result = {
  summary: "Both sessions reached the top of the rep range.",
  priority: [
    {
      ref: 1,
      reason: "Both sets were complete.",
      action: "Aim for eight clean reps.",
      checkpoint: "Compare all sets.",
    },
  ],
  exercises: [item],
};

test("recent comparable sessions allow one small increase or a hold", () => {
  assert.deepEqual(input.exercises[0].choices, { hold: 60, increase: 61.5 });
  assert.deepEqual(choice([log(1, [8, 8]), log(5, [8, 8])], { ...plan, reps: "8" }), { hold: 60 });
  assert.deepEqual(choice([log(1), log(8)], { ...plan, reps: "9" }), { hold: 60, increase: 61.5 });
  assert.deepEqual(choice([log(1, [5, 7]), log(4, [7, 7])]), { hold: 60, reduce: 57 });
});
test("single, mixed, stale, same-day and incomplete sessions never increase", () => {
  for (const logs of [
    [log(0)],
    [log(1), log(1)],
    [log(1), log(30)],
    [log(1, [11]), log(4)],
    [log(1), log(5, [11, 11], [55, 55])],
  ]) {
    assert.deepEqual(choice(logs), { hold: 60 });
  }
  assert.deepEqual(choice([log(1, [10, 10], [45, 60])]), { repeat: null });
  assert.deepEqual(choice([log(1, [12, 12], [5, 5]), log(4, [12, 12], [5, 5])]), { hold: 5 });
  assert.deepEqual(choice([log(1), log(8)], { ...plan, reps: "AMRAP" }), { hold: 60 });
});
test("bodyweight, timed and unmatched movements cannot invent load increases", () => {
  assert.deepEqual(choice([log(1, [12, 12], [0, 0])], { ...plan, type: "BODYWEIGHT" }), { reps: null });
  const duration = { ...log(1), sets: [{ setNumber: 1, weight: 0, reps: 0, duration: 30 }] };
  const snapshot = buildSnapshot([duration], [{ ...plan, type: "TIMED" }], 4, now);
  assert.deepEqual(snapshot.exercises[0].choices, { repeat: null });
  assert.equal(snapshot.exercises[0].sessions[0].sets[0].seconds, 30);
  assert.deepEqual(buildSnapshot([log(1)], [], 8, now).exercises[0].choices, { review: null });
  assert.deepEqual(buildSnapshot([log(1)], [plan, { ...plan, reps: "5" }], 8, now).exercises[0].choices, {
    review: null,
  });
});
test("workout data excludes private fields, status markers, and old logs", () => {
  const entry = {
    ...log(1),
    userId: "dontsend",
    notes: "dontsend",
    sets: [{ ...log(1).sets[0], notes: "dontsend" }],
  };
  const config = { ...plan, userId: "dontsend", notes: "dontsend" };
  const snapshot = buildSnapshot(
    [entry, { ...log(1), exerciseName: "SYSTEM_STATUS_COMPLETED" }, log(56), log(1, [])],
    [config, { ...config, name: "Row" }, { ...config, name: "Inactive", active: false }],
    4,
    now,
  );
  assert.equal(snapshot.exercises.length, 1);
  assert.equal(snapshot.exercises[0].sessions.length, 1);
  assert.deepEqual(snapshot.unlogged, [{ name: "Row", muscle: "Chest" }]);
  assert.doesNotMatch(JSON.stringify(snapshot), /dontsend/);
  assert.equal(
    requestSchema.safeParse({ weeks: 4, goal: "Strength", signature: "0".repeat(64), userId: "someone" })
      .success,
    false,
  );
});
test("advice must cover the exact movements and use permitted choices", () => {
  const valid = validateReview(result, input, "Strength", "s");
  assert.equal(valid.exercises[0].nextKg, 61.5);
  for (const exercises of [
    [],
    [item, item],
    [{ ...item, ref: 8 }],
    [{ ...item, decision: "reduce" }],
    [{ ...item, cue: "Use 120 kg." }],
  ]) {
    assert.throws(() => validateReview({ ...result, exercises }, input, "Strength", "s"));
  }
  assert.throws(() =>
    validateReview({ ...result, priority: [{ ...result.priority[0], ref: 4 }] }, input, "Strength", "s"),
  );
});
test("incomplete Gemini output retries with saved fallback, with only workout data in the prompt", async (t) => {
  const tried: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body));
    assert.equal(request.store, false);
    assert.deepEqual(JSON.parse(request.input[1].text), { goal: "Strength", ...input });
    tried.push(request.model);
    return Response.json({
      steps: [
        {
          type: "model_output",
          content: [
            {
              type: "text",
              text: JSON.stringify(tried.length === 1 ? { ...result, exercises: [] } : result),
            },
          ],
        },
      ],
    });
  });
  const answer = await generateReview(input, "Strength", "s", "fixture", ["test-primary", "test-backup"]);
  assert.ok(answer.ok);
  assert.equal(answer.data.exercises[0].nextKg, 61.5);
  assert.deepEqual(tried, ["test-primary", "test-backup"]);
});

test("coverage counts shared muscle days once and includes unlogged plans", () => {
  const another = { ...plan, name: "Incline", targetMuscle: "chest" };
  const planOnly = { ...plan, name: "Row", targetMuscle: "Back" };
  const snapshot = buildSnapshot(
    [log(2), log(8), { ...log(2), exerciseName: "Incline" }],
    [plan, another, planOnly],
    8,
    now,
  );
  assert.deepEqual(muscleCoverage(snapshot), [
    { label: "Chest", sets: 6, days: 2 },
    { label: "Back", sets: 0, days: 0 },
  ]);
  assert.deepEqual(choice([log(25)]), { review: null });
});
