import { localDay, shiftDay, targetForDay } from "./nutrition/fields";
import { workoutStatus } from "./workoutStatus";

type SetData = { weight: number; reps: number; duration?: number | null; distance?: number | null };
type Workout = {
  date: Date;
  dayName: string;
  status: string;
  exercises: { exerciseName: string; sets: SetData[] }[];
};
type Lift = { name: string; weight: number; reps: number };
type Session = { date: Date; lifts: Lift[] };
export type ProgressData = {
  sessions: Session[];
  weights: { date: Date; weight: number }[];
  scans: { day: string; weight: number }[];
  meals: { day: string; calories: number }[];
  targets: { day: string; singleDay: boolean; calories: number }[];
};
const normalized = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

// Old exercise logs store a name but no type. Exclude ambiguous names and
// timed sets. Historical lifts can outlive their routine configuration.
export function trainingSessions(workouts: Workout[], configs: { name: string; type: string }[]): Session[] {
  const excluded = new Set(configs.filter((c) => c.type !== "WEIGHTS").map((c) => normalized(c.name)));
  return workouts.flatMap((w) => {
    if (w.dayName === "SYSTEM_CYCLE_MARKER" || workoutStatus(w) === "SKIPPED") return [];
    const logged = w.exercises.filter(
      (e) =>
        !e.exerciseName.startsWith("SYSTEM_") &&
        e.sets.some((s) => s.reps > 0 || Number(s.duration) > 0 || Number(s.distance) > 0),
    );
    if (!logged.length) return [];
    const lifts = logged.flatMap((e) =>
      excluded.has(normalized(e.exerciseName))
        ? []
        : e.sets
            .filter((s) => s.weight > 0 && s.reps > 0 && !s.duration && !s.distance)
            .map(({ weight, reps }) => ({ name: e.exerciseName.trim(), weight, reps })),
    );
    return [{ date: w.date, lifts }];
  });
}

export function estimateMax({ weight, reps }: Pick<Lift, "weight" | "reps">) {
  if (reps < 1 || reps > 10 || weight <= 0) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}
function mean(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
export function change(values: (number | null)[]) {
  const valid = values.filter((n) => n !== null);
  return valid.length < 2 ? null : valid[valid.length - 1] - valid[0];
}
function best(values: (number | null)[]) {
  return values.reduce<number | null>((max, n) => (n != null && (max == null || n > max) ? n : max), null);
}
export function progress(data: ProgressData, today: string, count: 4 | 8 | 12, selected: string) {
  const first = shiftDay(today, 1 - count * 7);
  const inside = (d: string) => d >= first && d <= today;
  const sessions = data.sessions.map((s) => ({ ...s, day: localDay(s.date) })).filter((s) => inside(s.day));
  const training = new Set(sessions.map((s) => s.day));
  const lifts = sessions.flatMap((s) => s.lifts);
  const names = new Map<string, string>();
  for (const l of lifts) names.set(normalized(l.name), l.name);
  const choices = Array.from(names.values()).sort((a, b) => a.localeCompare(b));
  const exercise = choices.includes(selected) ? selected : choices[0];
  const selectedSets = (s: Session) =>
    s.lifts.filter((l) => exercise && normalized(l.name) === normalized(exercise));
  const daily = new Map<string, number>();
  for (const m of data.meals) if (inside(m.day)) daily.set(m.day, (daily.get(m.day) ?? 0) + m.calories);
  const calories = [...daily];
  const targets = [...data.targets].sort((a, b) => b.day.localeCompare(a.day));
  const gaps = calories.flatMap(([d, c]) => {
    const target = targetForDay(targets, d);
    return target ? [c - target.calories] : [];
  });
  // Scans are ordered by measurement time, then actual diary weigh-ins take priority.
  const body = new Map<string, number>();
  for (const s of data.scans) if (inside(s.day) && s.weight > 0) body.set(s.day, s.weight);
  for (const w of [...data.weights].sort((a, b) => a.date.getTime() - b.date.getTime())) {
    const d = localDay(w.date);
    if (inside(d) && w.weight > 0) body.set(d, w.weight);
  }
  const weeks = Array.from({ length: count }, (_, i) => {
    const start = shiftDay(first, i * 7),
      end = shiftDay(start, 6);
    const inWeek = (d: string) => d >= start && d <= end;
    const days = calories.filter(([day]) => inWeek(day));
    const weights = [...body].filter(([day]) => inWeek(day)).map(([, v]) => v);
    const workouts = sessions.filter((s) => inWeek(s.day));
    const sets = workouts.flatMap(selectedSets);
    return {
      start,
      end,
      weight: mean(weights),
      weighIns: weights.length,
      calories: mean(days.map(([, v]) => v)),
      logged: days.length,
      workouts: workouts.length,
      load: workouts.flatMap((s) => s.lifts).reduce((a, l) => a + l.weight * l.reps, 0),
      max: best(sets.map(estimateMax)),
      heaviest: best(sets.map((l) => l.weight)),
      sets: sets.length,
    };
  });
  const sets = sessions.flatMap(selectedSets);
  const top = sets.sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
  const byTraining = (worked: boolean) =>
    mean(calories.filter(([d]) => training.has(d) === worked).map(([, v]) => v));
  return {
    first,
    weeks,
    choices,
    exercise,
    top,
    sets: sets.length,
    workouts: sessions.length,
    load: weeks.reduce((a, w) => a + w.load, 0),
    max: best(weeks.map((w) => w.max)),
    strengthDelta: change(weeks.map((w) => w.max)),
    logged: daily.size,
    average: mean([...daily.values()]),
    trainingKcal: byTraining(true),
    otherKcal: byTraining(false),
    gap: mean(gaps),
    targetDays: gaps.length,
    weighIns: body.size,
    weightDelta: change(weeks.map((w) => w.weight)),
    lastWeight: weeks.filter((w) => w.weight != null).at(-1)?.weight ?? null,
  };
}
