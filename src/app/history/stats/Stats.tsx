"use client";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageTitle, PendingBars } from "@/components/ui";
import { gridProps, lineProps, tooltipProps, xAxisProps, yAxisProps } from "@/lib/chartTheme";
import { dayLabel, localDay } from "@/lib/nutrition/fields";
import { progress, type ProgressData } from "@/lib/progress";
import s from "./stats.module.css";

const num = (x: number | null, digits = 1) =>
  x == null ? "—" : x.toLocaleString("en-US", { maximumFractionDigits: digits });
const signed = (v: number, digits = 1) => (v > 0 ? "+" : "") + num(v, digits);
const date = (day: string) => dayLabel(day, { month: "short", day: "numeric" });
const subscribe = (listener: () => void) => {
  const timer = window.setInterval(listener, 60000);
  return () => window.clearInterval(timer);
};
type Week = ReturnType<typeof progress>["weeks"][number];

function Trend({
  weeks,
  metric,
  label,
}: {
  weeks: Week[];
  metric: "weight" | "max" | "heaviest";
  label: string;
}) {
  const chart = weeks.map((w) => ({ label: date(w.end), kg: w[metric] }));
  if (!chart.some((point) => point.kg != null))
    return (
      <p className={s.empty}>
        {metric === "weight"
          ? "Add a weigh-in or an InBody report to start tracking your weight."
          : "Log a weighted set of 1–10 reps to see a strength estimate."}
      </p>
    );
  return (
    <div className={s.chart} aria-label={label}>
      <ResponsiveContainer width="100%" height={170} minWidth={0}>
        <LineChart data={chart} margin={{ top: 12, left: 0, right: 18, bottom: 10 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...xAxisProps} />
          <YAxis
            {...yAxisProps}
            domain={[(v: number) => Math.max(0, Math.floor(v - 1)), (v: number) => Math.ceil(v + 1)]}
            tickFormatter={(v) => num(v)}
          />
          <Tooltip {...tooltipProps} formatter={(v) => [num(Number(v)) + " kg", label]} />
          <Line dataKey="kg" {...lineProps} connectNulls={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
function Delta({ value }: { value: number | null }) {
  return (
    <p className={s.delta}>
      {value == null
        ? "Log data in two weeks to compare"
        : signed(value) + " kg · first to latest recorded week"}
    </p>
  );
}
export default function Stats({ data }: { data: ProgressData }) {
  const [range, setRange] = useState<4 | 8 | 12>(8);
  const [selected, setSelected] = useState("");
  const today = useSyncExternalStore(subscribe, localDay, () => "");
  if (!today) return <PendingBars />;
  const p = progress(data, today, range, selected);
  const showMax = p.max != null;
  const lift = showMax ? "max" : "heaviest";
  const liftLabel = showMax ? "Estimated 1RM" : "Heaviest set";
  return (
    <div className={s.page}>
      <Link className="nut-action" href="/history">
        <ArrowLeft size={16} /> History
      </Link>
      <PageTitle
        title="Progress"
        eyebrow="Strength & weight"
        right={
          <div className={s.range}>
            {([4, 8, 12] as const).map((n) => (
              <button key={n} aria-pressed={range === n} onClick={() => setRange(n)}>
                {n} weeks
              </button>
            ))}
          </div>
        }
      />
      <div className={s.totals}>
        <div>
          <span>Workouts</span>
          <strong>{num(p.workouts)}</strong>
        </div>
        <div>
          <span>Volume · kg</span>
          <strong>{num(p.load, 0)}</strong>
        </div>
        <div>
          <span>Avg kcal / day</span>
          <strong>{num(p.average, 0)}</strong>
        </div>
        <div>
          <span>Days logged</span>
          <strong>
            {p.logged}
            <small> / {range * 7}</small>
          </strong>
        </div>
      </div>
      <div className={s.columns}>
        <section>
          <div className={s.row}>
            <h2>Strength</h2>
            {p.choices.length > 0 && (
              <select aria-label="Exercise" value={p.exercise} onChange={(e) => setSelected(e.target.value)}>
                {p.choices.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            )}
          </div>
          {!p.top ? (
            <p className={s.empty}>
              Log a set with weight and reps to compare your lifts. <Link href="/">Open training</Link>
            </p>
          ) : (
            <>
              <div className={s.value}>
                {num(p.max ?? p.top.weight)} <small>kg</small>{" "}
                <span>
                  {liftLabel}
                  {showMax ? " · best" : ""}
                </span>
              </div>
              {showMax ? (
                <Delta value={p.strengthDelta} />
              ) : (
                <p className={s.delta}>No sets in the 1–10 rep range for this lift.</p>
              )}
              <Trend metric={lift} weeks={p.weeks} label={liftLabel} />
              <div className={s.detail}>
                <span>Heaviest set</span>
                <b>
                  {num(p.top.weight)} kg × {p.top.reps} reps
                </b>
              </div>
              <div className={s.detail}>
                <span>Sets for this lift</span>
                <b>{p.sets}</b>
              </div>
              <p>
                Each point shows your best set for that week. Estimates use the Epley formula for 2–10 reps
                and actual weight for singles. Effort and technique affect estimates.
              </p>
            </>
          )}
        </section>
        <section>
          <div className={s.row}>
            <h2>Body weight</h2>
            <Link href="/history?view=body">
              Log weight <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className={s.value}>
            {num(p.lastWeight)} <small>kg</small> <span>Latest weekly average</span>
          </div>
          <Delta value={p.weightDelta} />
          <Trend metric="weight" weeks={p.weeks} label="Average weight" />
          <div className={s.detail}>
            <span>Days with weight</span>
            <b>{p.weighIns}</b>
          </div>
          <div className={s.detail}>
            <span>Avg vs calorie target</span>
            <b>{p.gap == null ? "—" : signed(p.gap, 0) + " kcal"}</b>
          </div>
          <p>
            Weight uses the last weigh-in each day, or InBody if there’s no weigh-in.{" "}
            {p.targetDays
              ? "Target comparison covers " + p.targetDays + " days with both a meal and a goal."
              : "Set a calorie target and log meals to compare intake with your goal."}
          </p>
        </section>
      </div>
      <section className={s.breakdown}>
        <div className={s.row}>
          <h2>Weekly breakdown</h2>
          <Link href="/nutrition">
            Meal diary <ArrowUpRight size={16} />
          </Link>
        </div>
        <p>
          Seven-day periods ending {date(today)}. Volume adds up weight × reps across all weighted sets.
          Calories average only days with meals, including partial logs. Planned meals count once eaten.
        </p>
        <div className={s.food}>
          <span>
            Workout days <b>{num(p.trainingKcal, 0)} kcal</b>
          </span>
          <span>
            Other days <b>{num(p.otherKcal, 0)} kcal</b>
          </span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Ending</th>
              <th>
                Volume
                <br />
                kg
              </th>
              <th>
                {showMax ? "Est. 1RM" : "Top set"}
                <br />
                kg
              </th>
              <th>
                Avg wt.
                <br />
                kg
              </th>
              <th>
                Avg
                <br />
                kcal
              </th>
              <th>
                Meal
                <br />
                days
              </th>
            </tr>
          </thead>
          <tbody>
            {[...p.weeks].reverse().map((w) => (
              <tr key={w.start}>
                <th>{date(w.end)}</th>
                <td>{w.load ? num(w.load, 0) : "—"}</td>
                <td>{num(w[lift])}</td>
                <td>{num(w.weight)}</td>
                <td>{num(w.calories, 0)}</td>
                <td>{w.logged}/7</td>
              </tr>
            ))}
          </tbody>
        </table>
        {p.exercise && (
          <p>
            {liftLabel} is for {p.exercise}. Dashes indicate missing records.
          </p>
        )}
      </section>
    </div>
  );
}
