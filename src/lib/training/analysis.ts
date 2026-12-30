import { normalizeType, type SetLog } from "../exerciseTypes";

export const windows = [4, 8, 12] as const;
export const goals = ["Strength", "Muscle growth", "Consistency"] as const;
export type Goal = (typeof goals)[number];
export type Config = {
  name: string;
  type: string;
  sets: number;
  reps: string;
  targetMuscle: string;
  active: boolean;
};
type Log = { exerciseName: string; date: Date; sets: SetLog[] };
export type Session = { day: string; sets: { kg: number; reps: number; seconds?: number; km?: number }[] };
type Choice = "hold" | "increase" | "reduce" | "reps" | "repeat" | "review";
type Options = { choices: Partial<Record<Choice, number | null>>; evidence: string };
export type Movement = Options & {
  ref: number;
  name: string;
  muscle: string;
  kind: string;
  plan: { sets: number; reps: string } | null;
  sessions: Session[];
};
export type Snapshot = { weeks: number; exercises: Movement[]; unlogged: { name: string; muscle: string }[] };

function repRange(target: string) {
  const match = /^(\d+)(?:\s*[-–—]\s*(\d+))?(?:\s*reps?)?$/i.exec(target.trim());
  if (!match) return null;
  const low = Number(match[1]),
    high = Number(match[2] ?? match[1]);
  return low > 0 && high >= low && high <= 200 ? { low, high } : null;
}

function options(kind: string, plan: Movement["plan"], sessions: Session[], now: Date): Options {
  const [last, prior] = sessions;
  if (kind === "TIMED" || kind === "CARDIO")
    return { choices: { repeat: null }, evidence: "Use duration or distance to compare sessions." };
  if (kind === "UNKNOWN")
    return {
      choices: { review: null },
      evidence: "The exercise no longer has a unique matching prescription.",
    };
  const load = last.sets[0].kg;
  if (!last.sets.every((s) => s.kg === load))
    return {
      choices: { repeat: null },
      evidence: "The last session used multiple loads. Keep the set pattern.",
    };
  const base: Options["choices"] = load === 0 ? { reps: null } : { hold: load };
  if (now.getTime() - Date.parse(last.day) > 21 * 86400000)
    return {
      choices: { review: null },
      evidence: "Your last session was over three weeks ago. Log a fresh baseline.",
    };
  if (!prior) return { choices: base, evidence: "Only one logged session in this period." };
  const range = plan && repRange(plan.reps);
  if (!range || !plan || !Number.isInteger(plan.sets) || plan.sets <= 0)
    return { choices: base, evidence: "A numeric set and rep target is needed to judge progression." };
  if (last.day === prior.day || now.getTime() - Date.parse(prior.day) > 21 * 86400000)
    return { choices: base, evidence: "Two separate, recent sessions are needed before progressing." };
  const pair = [last, prior];
  if (pair.some((session) => session.sets.length < plan.sets || session.sets.some((s) => s.kg !== load)))
    return { choices: base, evidence: "The two latest sessions differ in load or include incomplete sets." };
  const misses = pair.map(
    (session) => session.sets.slice(0, plan.sets).filter((s) => s.reps < range.low).length,
  );
  if (misses.every((n) => n > 0)) {
    const lower = Math.ceil(load * 0.95 * 2) / 2;
    if (lower > 0 && lower < load) base.reduce = lower;
    return {
      choices: base,
      evidence:
        "Below " +
        range.low +
        " reps on " +
        (misses[0] + misses[1]) +
        " of the last " +
        2 * plan.sets +
        " planned sets across both sessions.",
    };
  }
  const threshold = range.high + (range.high === range.low ? 1 : 0);
  const ready = pair.every((session) => session.sets.slice(0, plan.sets).every((s) => s.reps >= threshold));
  if (ready) {
    // Candidate loads use the logger's 0.5 kg steps. Never round above the increase cap.
    const next = load + Math.max(0.5, Math.round(load * 0.025 * 2) / 2);
    if (load > 0 && next <= load * 1.05 && Number.isInteger(next * 2)) base.increase = next;
    return {
      choices: base,
      evidence: "At least " + threshold + " reps on every planned set in both recent sessions.",
    };
  }
  return {
    choices: base,
    evidence: "The last two sessions have not both reached " + threshold + " reps on every planned set.",
  };
}

export function buildSnapshot(logs: Log[], configs: Config[], weeks: number, now: Date): Snapshot {
  const start = now.getTime() - weeks * 7 * 86400000;
  const grouped = new Map<string, Session[]>();
  for (const log of [...logs].sort((a, b) => b.date.getTime() - a.date.getTime())) {
    if (
      log.date.getTime() < start ||
      log.date > now ||
      !log.exerciseName.trim() ||
      log.exerciseName.startsWith("SYSTEM_")
    )
      continue;
    const sets = log.sets.flatMap((s) => {
      if (
        !Number.isFinite(s.weight) ||
        s.weight < 0 ||
        !Number.isInteger(s.reps) ||
        s.reps < 0 ||
        (!s.reps && !(s.duration && s.duration > 0))
      )
        return [];
      return [
        {
          kg: s.weight,
          reps: s.reps,
          ...(s.duration && s.duration > 0 ? { seconds: s.duration } : {}),
          ...(s.distance && s.distance > 0 ? { km: s.distance } : {}),
        },
      ];
    });
    if (!sets.length) continue;
    const entries = grouped.get(log.exerciseName) ?? [];
    entries.push({ day: log.date.toISOString().slice(0, 10), sets });
    grouped.set(log.exerciseName, entries);
  }
  const exercises: Movement[] = [];
  for (const [name, sessions] of grouped) {
    const matches = configs.filter((c) => c.name === name);
    const unique =
      matches.length &&
      matches.every(
        (c) =>
          c.type === matches[0].type &&
          c.sets === matches[0].sets &&
          c.reps === matches[0].reps &&
          c.targetMuscle === matches[0].targetMuscle,
      )
        ? matches[0]
        : null;
    const kind = unique ? normalizeType(unique.type) : "UNKNOWN";
    const plan = unique ? { sets: unique.sets, reps: unique.reps.slice(0, 64) } : null;
    const label = unique?.targetMuscle.trim().slice(0, 80) ?? "";
    exercises.push({
      ref: exercises.length + 1,
      name,
      muscle: label,
      kind,
      plan,
      sessions,
      ...options(kind, plan, sessions, now),
    });
  }
  const unlogged = configs
    .filter((c) => c.active && !grouped.has(c.name))
    .map((c) => ({ name: c.name, muscle: c.targetMuscle.trim().slice(0, 80) }));
  return { weeks, exercises, unlogged };
}

export function muscleCoverage(snapshot: Snapshot) {
  const rows = new Map<string, { label: string; days: Set<string>; sets: number }>();
  for (const m of [...snapshot.exercises, ...snapshot.unlogged.map((m) => ({ ...m, sessions: [] }))]) {
    if (!m.muscle) continue;
    const id = m.muscle.toLowerCase();
    const row = rows.get(id) ?? { label: m.muscle, days: new Set<string>(), sets: 0 };
    for (const session of m.sessions) {
      row.days.add(session.day);
      row.sets += session.sets.length;
    }
    rows.set(id, row);
  }
  return Array.from(rows.values(), (row) => ({ label: row.label, days: row.days.size, sets: row.sets })).sort(
    (a, b) => b.sets - a.sets,
  );
}

export function sessionText(s: Session, kind: string) {
  return s.sets
    .map((v) =>
      v.seconds
        ? v.seconds + " s" + (v.km ? " · " + v.km + " km" : "")
        : !v.kg
          ? v.reps + " reps"
          : (kind === "BODYWEIGHT" ? "+" : "") + v.kg + " kg × " + v.reps,
    )
    .join(" / ");
}

export function goalText(m: Pick<Movement, "plan" | "kind">) {
  return m.plan ? m.plan.sets + " × " + m.plan.reps : "No single target";
}
export function nextLabel(decision: Choice, kg: number | null, kind: string) {
  if (kg != null) return (kind === "BODYWEIGHT" ? "+" : "") + kg + " kg";
  if (decision === "reps") return kind === "BODYWEIGHT" ? "Bodyweight" : "Reps only";
  if (decision === "review") return "Review target";
  return kind === "TIMED" ? "Repeat time" : kind === "CARDIO" ? "Repeat round" : "Repeat loads";
}
