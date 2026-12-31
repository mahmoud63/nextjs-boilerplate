export type ReportFields = Record<string, string | number>;
export type Metric = {
  key: string;
  label: string;
  unit?: string;
  text?: boolean;
  long?: boolean;
  signed?: boolean;
};
const number = (key: string, label: string, unit = "kg", signed = false): Metric => ({
  key,
  label,
  unit,
  signed,
});
const text = (key: string, label: string, long = false): Metric => ({ key, label, text: true, long });

export const regions = [
  ["leftArm", "Left arm"],
  ["rightArm", "Right arm"],
  ["trunk", "Trunk"],
  ["leftLeg", "Left leg"],
  ["rightLeg", "Right leg"],
] as const;

export const referenceMetrics = [
  number("weight", "Weight"),
  number("skeletalMuscle", "Skeletal muscle mass"),
  number("fatMass", "Fat mass"),
  number("bmi", "BMI", "kg/m²"),
  number("fatRatio", "Body fat", "%"),
  number("obesityLevel", "Obesity level", "%"),
];

export const groups: { title: string; fields: Metric[] }[] = [
  {
    title: "Measurement",
    fields: [
      text("measuredAt", "Local date and time (YYYY-MM-DDTHH:mm:ss)"),
      text("name", "Name"),
      text("sex", "Sex"),
      number("age", "Age", "years"),
      number("height", "Height", "cm"),
      number("healthScore", "Health score", "points"),
      text("bodyType", "Selected body type"),
    ],
  },
  {
    title: "Body composition",
    fields: [
      ...referenceMetrics,
      number("bodyWater", "Total body water"),
      number("protein", "Protein mass"),
      number("minerals", "Minerals"),
      number("fatFreeMass", "Fat-free mass"),
      number("subcutaneousFat", "Subcutaneous fat mass"),
      number("bodyAge", "Body age", "years"),
      number("visceralFat", "Visceral fat level", ""),
      number("recommendedCalories", "Recommended calorie intake", "kcal/day"),
    ],
  },
  {
    title: "Weight control",
    fields: [
      number("standardWeight", "Standard weight"),
      number("weightControl", "Weight control", "kg", true),
      number("fatControl", "Fat control", "kg", true),
      number("muscleControl", "Muscle control", "kg", true),
      number("bmr", "Basal metabolic rate", "kcal/day"),
    ],
  },
  {
    title: "Segmental fat",
    fields: regions.flatMap(([key, label]) => [
      number(key + "Fat", label + " fat"),
      number(key + "FatPct", label + " fat vs reference", "%"),
    ]),
  },
  {
    title: "Segmental muscle",
    fields: regions.flatMap(([key, label]) => [
      number(key + "Muscle", label + " muscle"),
      number(key + "MusclePct", label + " muscle vs reference", "%"),
    ]),
  },
  {
    title: "Report reference ranges",
    fields: referenceMetrics.flatMap((m) => [
      number(m.key + "Min", m.label + " minimum", m.unit),
      number(m.key + "Max", m.label + " maximum", m.unit),
    ]),
  },
  {
    title: "Chart scales and labels",
    fields: [
      ...referenceMetrics.map((m) => text(m.key + "Scale", m.label + " axis ticks and units", true)),
      text("muscleBands", "Muscle and fat chart bands"),
      text("obesityBands", "Obesity chart bands"),
      text("bodyTypeGrid", "Body type matrix, row by row", true),
      text("legend", "Chart legends and axis labels", true),
    ],
  },
  {
    title: "Device and notes",
    fields: [
      text("reportTitle", "Report title"),
      text("device", "Scale model"),
      text("deviceId", "Device identifier"),
      text("formula", "Composition formula", true),
      text("footer", "Report disclaimer", true),
      text("other", "Other printed values, units, annotations and dates", true),
      text("uncertain", "Unclear readings to verify", true),
    ],
  },
];
export const metrics = groups.flatMap((group) => group.fields);
export const numericMetrics = metrics.filter((m) => !m.text);
export type BodyEntry = { id: string; measuredAt: string; fields: ReportFields };
export type GeminiOptions = { configured: boolean; primary: string; fallback: string };
export const models = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-helium",
];
export const defaultOptions: GeminiOptions = { configured: false, primary: models[0], fallback: models[1] };
export const categories = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;
export type Food = {
  name: string;
  portion: string;
  calories: number;
  protein?: number;
  carbs?: number;
  fat?: number;
};
export type Meal = { id: string; category: string; day: string; items: Food[]; note: string };
export type Diary = {
  planned: import("./plans").PlanEntry[];
  meals: Meal[];
  target: number | null;
  singleDay: boolean;
  days: { day: string; target: number | null; total: number; count: number }[];
};
export const sumCalories = (items: readonly Pick<Food,"calories">[]) => items.reduce((sum, item) => sum + item.calories, 0);
export function shiftDay(day: string, offset: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
export function localDay(now=new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
export function dayLabel(
  day: string,
  options: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" },
) {
  return new Date(day.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", options);
}
export function targetForDay(records: { day: string; singleDay: boolean; calories: number }[], day: string) {
  // Records are ordered most recent first. Overrides never carry over to a later date.
  return (
    records.find((record) => record.singleDay && record.day === day) ??
    records.find((record) => !record.singleDay && record.day <= day)
  );
}
