import test from "node:test";
import assert from "node:assert/strict";
import { shiftDay, targetForDay, sumCalories, metrics } from "../src/lib/nutrition/fields";
import { goalSchema, mealSchema, preferencesSchema, readFields } from "../src/lib/nutrition/validate";
import { extract, parseExtraction } from "../src/lib/nutrition/gemini";

const day = "2024-02-29";
const image = { mime_type: "image/jpeg", data: "sample" };
const food = { name: "Soup", portion: "1 bowl", calories: 210 };
const response = (data: unknown) => ({
  steps: [
    { type: "thought" },
    { type: "model_output", content: [{ type: "text", text: JSON.stringify(data) }] },
  ],
});

test("targets start on the selected date and an override lasts one day", () => {
  const records = [
    { day, singleDay: true, calories: 1800 },
    { day: "2024-02-28", singleDay: false, calories: 2000 },
  ];
  assert.equal(targetForDay(records, "2024-02-27"), undefined);
  assert.equal(targetForDay(records, day)?.calories, 1800);
  assert.equal(shiftDay(day, 1), "2024-03-01");
  assert.equal(targetForDay(records, shiftDay(day, 1))?.calories, 2000);
  assert.equal(goalSchema.safeParse({ ...records[0], day: "2025-02-29" }).success, false);
});

test("unknown macros stay unknown and invalid calories cannot be saved", () => {
  const meal = { category: "Snack", day, items: [food, food] };
  const parsed = mealSchema.parse(meal);
  assert.equal(sumCalories(parsed.items), 420);
  assert.equal(parsed.items[0].fat, undefined);
  for (const calories of [-5, 0.8, Infinity, "80"]) {
    assert.equal(mealSchema.safeParse({ ...meal, items: [{ ...food, calories }] }).success, false);
  }
});

test("report fields preserve zeros, signed changes, original script and segment ratios", () => {
  const report = {
    measuredAt: day + "T10:00",
    name: "مثال",
    muscleControl: 0,
    weightControl: -5.5,
    leftLegFatPct: 215.5,
    leftLegFat: 1.3,
    rightLegMuscle: 5,
  };
  const normalized = readFields({ ...report, unknown: 10 });
  assert.deepEqual(normalized, { ...report, measuredAt: day + "T10:00:00" });
  assert.equal(new Set(metrics.map((m) => m.key)).size, metrics.length);
  assert.throws(() => readFields({ measuredAt: report.measuredAt, age: 43 }));
  assert.throws(() => readFields({ ...report, fatRatio: 215 }));
  assert.throws(() => readFields({ ...report, measuredAt: "2025-02-29T10:00" }));
  assert.equal(readFields({ weight: 75, bmi: "unreadable" }, true).bmi, undefined);
});

test("a non-meal and unreadable report do not turn into zero-calorie entries or fake readings", () => {
  assert.throws(() => parseExtraction("meal", response({ items: [] })));
  assert.throws(() => parseExtraction("report", response({ name: "unreadable" })));
  assert.throws(() => parseExtraction("meal", { steps: [] }));
});

test("one retry on quota failure, with an inline photo and stateless requests", async (t) => {
  const attempts: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body));
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/interactions");
    assert.equal(request.store, false);
    assert.equal(request.input[1].data, image.data);
    attempts.push(request.model);
    if (attempts.length === 1) return new Response(null, { status: 429 });
    return Response.json(response({ items: [food] }));
  });
  const result = await extract("meal", image, "fixture", ["primary", "fallback"]);
  assert.ok(result.ok);
  assert.deepEqual(attempts, ["primary", "fallback"]);
  assert.equal(result.model, "fallback");
});

test("a refused key stops retries and does not display Google's error body", async (t) => {
  const request = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("example secret", { status: 401 }),
  );
  const result = await extract("report", image, "fixture", ["primary", "fallback"]);
  assert.equal(result.ok, false);
  assert.equal(request.mock.callCount(), 1);
  assert.doesNotMatch(JSON.stringify(result), /example secret/);
  assert.equal(
    preferencesSchema.safeParse({ primary: "gemini-a1", fallback: "gemini-a1", key: "" }).success,
    false,
  );
});
