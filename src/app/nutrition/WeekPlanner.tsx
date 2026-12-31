"use client";
import Link from "next/link";
import { useState, useEffect, useTransition, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button, PendingBars } from "@/components/ui";
import { categories, dayLabel, localDay, shiftDay, sumCalories } from "@/lib/nutrition/fields";
import {
  weekStart,
  type PlanWeek,
  type PlanEntry,
  type PlannerPerson,
  type PlanChange,
} from "@/lib/nutrition/plans";
import { MealFields, RepeatDays, readMeal } from "./MealFields";
import { mealWeek } from "./planActions";
import s from "./planner.module.css";

type Props = { initialDay: string; choose: (date: string) => void } & (
  | { person: PlannerPerson; diary?: never; controls: (add: () => void, busy: boolean) => ReactNode }
  | { person?: never; controls?: never; diary: (day: string) => void }
);
function requestFor(day: string, link: string | undefined) {
  return link === undefined ? { scope: "personal", day } : { scope: "trainee", link, day };
}
const fullDate = (day: string) => dayLabel(day, { weekday: "long", month: "short", day: "numeric" });
function seven(start: string) {
  return Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
}
const num = (n: number) => n.toLocaleString("en-US");

export default function WeekPlanner({ person, controls, initialDay, choose, diary }: Props) {
  const [day, setDay] = useState(() => initialDay || localDay());
  const [plan, setPlan] = useState<PlanWeek | null>(null);
  const [draft, setDraft] = useState<PlanEntry | null>(null);
  const [confirm, setConfirm] = useState<string>("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [retry, setRetry] = useState(0);
  const link = person?.link;
  const startDate = weekStart(day);
  const days = seven(startDate);

  useEffect(() => {
    let current = true;
    mealWeek(requestFor(startDate, link))
      .then((r) => {
        if (current) {
          if (r.ok) setPlan(r.data);
          else setError(r.error);
        }
      })
      .catch(() => {
        if (current) setError("Couldn’t load your plan. Try again.");
      });
    return () => {
      current = false;
    };
  }, [startDate, link, retry]);
  function reset() {
    setDraft(null);
    setConfirm("");
    setMessage("");
    setError("");
  }
  function go(date: string) {
    if (weekStart(date) !== startDate) setPlan(null);
    if (!plan && error) setRetry((n) => n + 1);
    reset();
    choose(date);
    setDay(date);
  }
  function change(action: PlanChange) {
    setError("");
    setMessage("");
    start(async () => {
      try {
        const result = await mealWeek(requestFor(day, link), action);
        if (!result.ok) {
          setError(result.error);
          scrollSummary();
          return;
        }
        setPlan(result.data);
        reset();
        scrollSummary();
        if (action.kind === "copy") go(shiftDay(day, 7));
        setMessage(
          action.kind === "remove"
            ? "Meal removed."
            : action.kind === "copy"
              ? "Copied to this week."
              : action.kind === "add" && action.days.length > 1
                ? "Planned for " + action.days.length + " days."
                : person
                  ? "Saved to " + person.name + "’s plan."
                  : "Meal saved.",
        );
      } catch {
        setError("Couldn’t confirm the change. Reload the plan.");
        scrollSummary();
      }
    });
  }
  const entries = plan?.entries ?? [];
  const meals = categories.flatMap((category) =>
    entries.filter((e) => e.day === day && e.category === category),
  );
  const daily = sumCalories(meals);
  const target = plan?.targets[days.indexOf(day)];
  const editable = draft;
  return (
    <div className={s.planner}>
      {controls?.(() => {
        reset();
        window.requestAnimationFrame(() => {
          document.getElementById("meal-form")?.scrollIntoView({ block: "start" });
          document
            .querySelector<HTMLInputElement>('#meal-form input[name="name"]')
            ?.focus({ preventScroll: true });
        });
      }, pending || !plan)}
      <div className={s.top}>
        <div>
          <p className="section-label">{person ? "Weekly meals" : "My weekly meals"}</p>
          <h2>
            {dayLabel(startDate, { month: "short", day: "numeric" })} –{" "}
            {dayLabel(days.filter((d) => !d.startsWith("+")).at(-1)!, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </h2>
        </div>
        <div className={s.tools}>
          <div className={s.move}>
            <button
              aria-label="Previous week"
              onClick={() => go(shiftDay(day, -7))}
              disabled={pending || startDate <= "1900-01-01"}
            >
              <ChevronLeft size={19} />
            </button>
            <button disabled={pending} onClick={() => go(localDay())}>
              This week
            </button>
            <button
              aria-label="Next week"
              onClick={() => go(shiftDay(day, 7))}
              disabled={pending || shiftDay(day, 7).startsWith("+")}
            >
              <ChevronRight size={19} />
            </button>
          </div>
        </div>
      </div>
      {person && (
        <Link className="nut-action" href={"/coaching/" + link + "?tab=meals&day=" + day}>
          <ArrowLeft size={15} /> {person.name}’s diary
        </Link>
      )}
      <div className={s.week}>
        {days.map((d, i) => {
          if (d.startsWith("+")) return <span key={i} />;
          const rows = entries.filter((e) => e.day === d);
          const calories = sumCalories(rows);
          const goal = plan?.targets[i];
          return (
            <button
              key={d}
              aria-label={fullDate(d)}
              aria-current={day === d ? "date" : undefined}
              disabled={pending}
              onClick={() => go(d)}
            >
              <span>{dayLabel(d, { weekday: "short" })}</span>
              <b>{Number(d.slice(-2))}</b>
              <i>
                <em
                  style={{
                    width: (goal ? Math.min(100, (calories * 100) / goal) : rows.length ? 100 : 0) + "%",
                  }}
                />
              </i>
              <small>{rows.length ? num(calories) : "–"}</small>
            </button>
          );
        })}
      </div>
      <div id="week-summary" className={s.summary}>
        <span>Planned kcal · {new Set(entries.map((e) => e.day)).size}/7 days</span>
        {entries.some((m) => !person || m.assignedHere) && !shiftDay(startDate, 13).startsWith("+") && (
          <button
            className="nut-action"
            disabled={pending}
            onClick={() => {
              reset();
              setConfirm("copy");
            }}
          >
            <Copy size={15} /> Copy to next week
          </button>
        )}
      </div>
      {confirm === "copy" && (
        <div className={s.question}>
          <p>
            {person
              ? "Copy only meals you assigned to " + person.name + " into next week?"
              : "Copy this schedule into next week?"}{" "}
            Existing plans won’t be overwritten.
          </p>
          <Button size="sm" variant="secondary" disabled={pending} onClick={reset}>
            Cancel
          </Button>
          <Button size="sm" loading={pending} onClick={() => change({ kind: "copy" })}>
            Copy week
          </Button>
        </div>
      )}
      {message && (
        <p role="status" className={s.feedback}>
          {message}
        </p>
      )}
      {error && (
        <div role="alert" className={s.question}>
          {error}
          <button
            className="nut-action"
            onClick={() => {
              reset();
              setPlan(null);
              setRetry((n) => n + 1);
            }}
          >
            Reload plan
          </button>
        </div>
      )}
      {!plan ? (
        !error && <PendingBars />
      ) : (
        <div className={s.split}>
          <section>
            <p className="section-label">{fullDate(day)}</p>
            <div className={s.amount}>
              {num(daily)} <small>{target ? "/ " + num(target) + " " : ""}kcal</small>
            </div>
            <p className="nut-copy">
              {target
                ? daily > target
                  ? num(daily - target) + " kcal above target"
                  : num(target - daily) + " kcal left to plan"
                : "No calorie target set"}
              {link ? " · " + person?.name : ""}
            </p>
            {meals.length === 0 && (
              <p className={s.empty}>
                No meals planned for this day. Add one or repeat it across several days.
              </p>
            )}
            {meals.map((m) => (
              <div key={m.id} className={s.item}>
                <div>
                  <small>
                    {m.category}
                    {m.fromCoach ? " · Coach" : ""}
                    {m.actual ? " · Changed" : m.logged ? " · Logged" : ""}
                  </small>
                  <strong>{m.name}</strong>
                  {m.actual && (
                    <p>
                      Logged {m.actual.name} · {num(m.actual.calories)} kcal
                    </p>
                  )}
                  <p>
                    {!m.actual &&
                      [m.portion, m.protein != null ? m.protein + " g protein" : ""]
                        .filter(Boolean)
                        .join(" · ")}
                  </p>
                </div>
                <b>{num(m.calories)} kcal</b>
                {m.canEdit ? (
                  <>
                    <button
                      disabled={pending}
                      aria-label={"Edit " + m.name}
                      onClick={() => {
                        reset();
                        setDraft(m);
                        scrollForm();
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      disabled={pending}
                      aria-label={"Remove " + m.name}
                      onClick={() => {
                        reset();
                        setConfirm(m.id);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                ) : m.logged ? (
                  <Check size={18} />
                ) : null}
                {confirm === m.id && (
                  <div className={s.question}>
                    <p>Remove this meal from {fullDate(day)}?</p>
                    <Button size="sm" variant="secondary" onClick={reset}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={pending}
                      onClick={() => change({ kind: "remove", ref: { id: m.id, revision: m.revision } })}
                    >
                      Remove meal
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {diary && (
              <button className="nut-action mt-4" disabled={pending} onClick={() => diary(day)}>
                Open this day in Calories <ArrowRight size={15} />
              </button>
            )}
          </section>
          <aside id="meal-form">
            <h3>{editable ? "Edit meal" : person ? "Custom meal" : "Plan a meal"}</h3>
            <p className="nut-copy">
              {person
                ? "Only " + person.name + " gets this meal. It stays out of your library."
                : "Planned calories count only when you log the meal."}
            </p>
            <form
              key={(editable?.id ?? "add") + day + entries.length + link}
              className="nut-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const food = readMeal(form);
                change(
                  editable
                    ? { kind: "edit", food, ref: { id: editable.id, revision: editable.revision } }
                    : { kind: "add", food, days: [day, ...form.getAll("repeat").map(String)] },
                );
              }}
            >
              <MealFields
                editable={editable}
                category={categories.find((c) => !meals.some((m) => m.category === c)) ?? "Snack"}
              />
              {!editable && (
                <RepeatDays
                  current={day}
                  days={days
                    .filter((d) => !d.startsWith("+"))
                    .map((d) => ({ value: d, label: dayLabel(d, { weekday: "short" }) }))}
                />
              )}
              <div className={s.tools}>
                {editable && (
                  <Button type="button" variant="secondary" disabled={pending} onClick={reset}>
                    Cancel
                  </Button>
                )}
                <Button
                  loading={pending}
                  type="submit"
                  icon={editable ? <Check size={17} /> : <Plus size={17} />}
                >
                  {editable ? "Save changes" : person ? "Assign meal" : "Add to plan"}
                </Button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
function scrollSummary() {
  if (window.matchMedia("(max-width:800px)").matches)
    document.getElementById("week-summary")?.scrollIntoView({ block: "start" });
}
function scrollForm() {
  if (window.matchMedia("(max-width:800px)").matches)
    document.getElementById("meal-form")?.scrollIntoView({ block: "start" });
}
