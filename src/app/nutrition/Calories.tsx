"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowLeft,
  PenLine,
  Check,
  Camera,
  Utensils,
  Trash2,
} from "lucide-react";
import { Button, PendingBars, Field } from "@/components/ui";
import {
  categories,
  dayLabel,
  localDay,
  shiftDay,
  sumCalories,
  type Diary,
  type Food,
  type GeminiOptions,
  type Meal,
} from "@/lib/nutrition/fields";
import type { PlanEntry } from "@/lib/nutrition/plans";
import s from "./planner.module.css";
import { logPlannedMeal, getDiary, removeMeal, saveMeal, setTarget } from "./actions";
import ScanPhoto from "./ScanPhoto";

const macros = ["protein", "carbs", "fat"] as const;
const format = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
type Props = {
  options: GeminiOptions;
  planDay: (day: string) => void;
  selected: string;
  setSelected: (day: string) => void;
  suggested: number | null;
  clearSuggestion: () => void;
};

export default function Calories({
  planDay,
  options,
  selected,
  setSelected,
  suggested,
  clearSuggestion,
}: Props) {
  const [day] = useState(() => selected || localDay());
  const [data, setData] = useState<Diary | null>(null);
  const [goal, setGoal] = useState(suggested != null);
  const [editing, setEditing] = useState<Meal | "new" | null>(null);
  const [replacement, setReplacement] = useState<PlanEntry | null>(null);
  function openEditor(meal: Meal | "new" | null, swap: PlanEntry | null = null) {
    setReplacement(swap);
    setError("");
    setEditing(meal);
    window.scrollTo(0, 0);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    getDiary(day)
      .then((result) => {
        if (!active) return;
        if (result.ok) setData(result.data);
        else setError(result.error);
      })
      .catch(() => {
        if (active) setError("Couldn’t load the diary.");
      });
    return () => {
      active = false;
    };
  }, [day, retry]);

  async function update(action: () => ReturnType<typeof getDiary>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setData(result.data);
      if (editing) openEditor(null);
      setGoal(false);
      clearSuggestion();
    } catch {
      setError("Couldn’t save changes. Check your connection.");
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return error ? (
      <div>
        <p role="alert">{error}</p>
        <Button
          onClick={() => {
            setError("");
            setRetry((n) => n + 1);
          }}
        >
          Retry
        </Button>
      </div>
    ) : (
      <PendingBars />
    );
  if (editing)
    return (
      <MealEditor
        day={day}
        options={options}
        replacement={replacement}
        meal={editing === "new" ? null : editing}
        busy={busy}
        error={error}
        close={() => {
          openEditor(null);
          setError("");
        }}
        update={update}
      />
    );
  const foods = data.meals.flatMap((m) => m.items);
  const eaten = sumCalories(foods);
  const balance = (data.target ?? 0) - eaten;
  const scale = Math.max(1, ...data.days.map((d) => Math.max(d.target ?? 0, d.total)));
  const today = localDay();

  return (
    <div className="nutrition-layout">
      <section className="energy">
        <div className="nut-date">
          <button
            aria-label="Previous day"
            disabled={busy || day === "1900-01-01"}
            onClick={() => setSelected(shiftDay(day, -1))}
          >
            <ChevronLeft />
          </button>
          <label>
            {day === today ? "Today · " : ""}
            {dayLabel(day, { day: "numeric", month: "short", year: "numeric" })}
            <input
              aria-label="Diary date"
              type="date"
              min="1900-01-01"
              max="9999-12-31"
              value={day}
              disabled={busy}
              onClick={(e) => {
                if (e.currentTarget.showPicker) {
                  e.preventDefault();
                  e.currentTarget.showPicker();
                }
              }}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid) setSelected(e.target.value);
              }}
            />
          </label>
          <button
            aria-label="Next day"
            disabled={busy || day === "9999-12-31"}
            onClick={() => setSelected(shiftDay(day, 1))}
          >
            <ChevronRight />
          </button>
        </div>
        {day !== today && (
          <button className="nut-action" onClick={() => setSelected(today)}>
            Back to today
          </button>
        )}
        <div className="energy-tally">
          <strong>{format(eaten)}</strong> <span>kcal eaten</span>
        </div>
        <div
          className="calorie-track"
          role="img"
          aria-label={data.target ? eaten + " of " + data.target + " calories" : "No daily goal"}
        >
          <span style={{ width: (data.target ? Math.min(100, (eaten / data.target) * 100) : 0) + "%" }} />
        </div>
        <div className="nut-row">
          <p>
            {data.target
              ? format(Math.abs(balance)) + (balance < 0 ? " kcal over" : " kcal left")
              : "Choose a calorie goal"}
          </p>
          <button
            className="nut-action"
            disabled={busy}
            onClick={() => {
              setGoal(!goal);
              clearSuggestion();
              setError("");
            }}
          >
            <PenLine size={15} />
            {data.target
              ? format(data.target) + " kcal" + (data.singleDay ? " · one day" : " daily")
              : "Set target"}
          </button>
        </div>
        {goal && (
          <form
            className="goal-form nut-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void update(() =>
                setTarget({
                  day,
                  calories: Number(form.get("calories")),
                  singleDay: form.get("scope") === "day",
                }),
              );
            }}
          >
            <Field
              label="Calorie target"
              name="calories"
              suffix="kcal"
              required
              min={1}
              max={50000}
              type="number"
              inputMode="numeric"
              defaultValue={suggested ?? data.target ?? ""}
            />
            <label className="nut-label">
              Apply to
              <select name="scope" defaultValue={data.singleDay ? "day" : "daily"}>
                <option value="daily">This day and future days</option>
                <option value="day">Only this day</option>
              </select>
            </label>
            {suggested != null && (
              <p className="nut-copy">From your report. Adjust this number before saving if needed.</p>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="nut-row">
              <Button type="submit" loading={busy}>
                Save target
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setGoal(false);
                  clearSuggestion();
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
        <div className="daily-macros">
          {macros.map((key) => {
            const known = foods.filter((food) => food[key] != null);
            return (
              <div key={key}>
                <span>{key}</span>
                <strong>
                  {known.length
                    ? format(known.reduce((a, f) => a + (f[key] ?? 0), 0)) +
                      " g" +
                      (known.length < foods.length ? "+" : "")
                    : "—"}
                </strong>
              </div>
            );
          })}
        </div>
        {macros.some((k) => foods.some((f) => f[k] != null) && foods.some((f) => f[k] == null)) && (
          <p className="nut-copy">+ indicates a partial total.</p>
        )}
        <div className="energy-week">
          <h3>Last 7 days</h3>
          <div className="day-bars">
            {data.days.map((entry) => (
              <button
                key={entry.day}
                disabled={entry.day < "1900-01-01" || busy}
                aria-current={day === entry.day ? "date" : undefined}
                aria-label={entry.day + ", " + entry.total + " kcal"}
                onClick={() => {
                  setSelected(entry.day);
                  window.scrollTo(0, 0);
                }}
              >
                <small>{entry.count ? format(entry.total) : "–"}</small>
                <span>
                  <i style={{ height: (entry.total / scale) * 100 + "%" }} />
                  {entry.target && <b style={{ bottom: (entry.target / scale) * 100 + "%" }} />}
                </span>
                {dayLabel(entry.day, { weekday: "short" })}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="diary">
        <div className="nut-row">
          <h2 className="subhead">Meals</h2>
          <Button
            disabled={busy}
            onClick={() => {
              openEditor("new");
              setGoal(false);
              clearSuggestion();
              setError("");
            }}
            icon={<Plus size={17} />}
          >
            Add meal
          </Button>
        </div>

        {error && !goal && (
          <div role="alert">
            {error}{" "}
            <button
              className="nut-action"
              onClick={() => {
                setError("");
                setData(null);
                setRetry((n) => n + 1);
              }}
            >
              Reload diary
            </button>
          </div>
        )}
        <div className={s.summary}>
          <span>
            {data.planned.length
              ? data.planned.filter((p) => p.logged).length +
                " of " +
                data.planned.length +
                " planned meals logged"
              : "No meals planned"}
          </span>
          <button className="nut-action" disabled={busy} onClick={() => planDay(day)}>
            Plan my week <ChevronRight size={15} />
          </button>
        </div>
        {categories
          .flatMap((c) => data.planned.filter((p) => !p.logged && p.category === c))
          .map((p) => (
            <div key={p.id} className={s.item}>
              <div>
                <small>
                  {p.category} · {p.fromCoach ? "Coach’s plan" : "Planned"}
                </small>
                <strong>{p.name}</strong>
                <p>
                  {[p.portion, p.protein != null ? format(p.protein) + " g protein" : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <b>{format(p.calories)} kcal</b>
              <div className={s.tools}>
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void update(() => logPlannedMeal(day, { id: p.id, revision: p.revision }))}
                  icon={<Check size={16} />}
                >
                  Mark eaten
                </Button>
                <button
                  className="nut-action"
                  disabled={busy}
                  onClick={() => {
                    openEditor("new", p);
                    setGoal(false);
                    clearSuggestion();
                  }}
                >
                  <Camera size={17} /> Swap meal
                </button>
              </div>
            </div>
          ))}
        {!data.meals.length && !data.planned.length && (
          <div className="nut-empty">
            <Utensils size={32} />
            <h3>Your first meal</h3>
            <p>Estimate calories from a photo or enter your food and portions by hand.</p>
          </div>
        )}
        {categories.map((category) =>
          data.meals
            .filter((m) => m.category === category)
            .map((meal) => (
              <button
                key={meal.id}
                className="meal-line"
                disabled={busy}
                onClick={() => {
                  openEditor(meal);
                  setGoal(false);
                  clearSuggestion();
                  setError("");
                }}
              >
                <span>
                  <small>
                    {meal.category}
                    {data.planned.find((p) => p.id === meal.id)?.actual
                      ? " · Changed from plan"
                      : data.planned.some((p) => p.id === meal.id)
                        ? " · Logged from plan"
                        : ""}
                  </small>
                  <strong>{meal.items.map((i) => i.name).join(", ")}</strong>
                  <small>
                    {meal.items
                      .map((i) => i.portion)
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                <b>{format(sumCalories(meal.items))} kcal</b>
                <ChevronRight size={18} />
              </button>
            )),
        )}
      </section>
    </div>
  );
}

type Draft = { name: string; portion: string; calories: string; protein: string; carbs: string; fat: string };
function draft(food?: Food): Draft {
  return {
    name: food?.name ?? "",
    portion: food?.portion ?? "",
    calories: String(food?.calories ?? ""),
    protein: String(food?.protein ?? ""),
    carbs: String(food?.carbs ?? ""),
    fat: String(food?.fat ?? ""),
  };
}

function MealEditor({
  replacement,
  meal,
  options,
  day,
  busy,
  error,
  close,
  update,
}: {
  meal: Meal | null;
  replacement: PlanEntry | null;
  options: GeminiOptions;
  day: string;
  busy: boolean;
  error: string;
  close: () => void;
  update: (action: () => ReturnType<typeof getDiary>) => Promise<void>;
}) {
  const [items, setItems] = useState<Draft[]>(meal?.items.map(draft) ?? [draft()]);
  const [note, setNote] = useState(meal?.note ?? "");
  const [scanning, setScanning] = useState(false);
  function change(index: number, key: keyof Draft, value: string) {
    setItems(items.map((item, i) => (i === index ? { ...item, [key]: value } : item)));
  }
  function submit(form: HTMLFormElement) {
    const category = new FormData(form).get("category");
    const foods = items.map((item) => ({
      name: item.name,
      portion: item.portion,
      calories: Number(item.calories),
      ...Object.fromEntries(macros.filter((k) => item[k] !== "").map((k) => [k, Number(item[k])])),
    }));
    void update(() =>
      saveMeal(
        { id: meal?.id, day, category, items: foods, note },
        replacement ? { id: replacement.id, revision: replacement.revision } : undefined,
      ),
    );
  }
  return (
    <>
      <button type="button" className="nut-action nut-back" onClick={close} disabled={busy}>
        <ArrowLeft size={16} /> Meals · {dayLabel(day)}
      </button>
      <div className="nutrition-layout">
        <section>
          <h2 className="subhead">{meal ? "Edit meal" : replacement ? "Swap meal" : "Add meal"}</h2>
          {replacement && (
            <p className="nut-copy">
              Instead of {replacement.name}, log what you ate. Take a photo or enter the food below. Only the
              replacement counts.
            </p>
          )}
          <ScanPhoto
            options={options}
            kind="meal"
            onBusy={setScanning}
            onMeal={(foods, notes) => {
              setItems(foods.map(draft));
              setNote(notes);
            }}
          />
          <p className="nut-copy">
            Photo estimates depend on portions and ingredients. Check serving sizes and calories before
            saving.
          </p>
        </section>
        <form
          className="nut-stack"
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <label className="nut-label">
            Meal
            <select name="category" defaultValue={meal?.category ?? replacement?.category ?? "Breakfast"}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {items.map((item, index) => (
            <fieldset className="item-editor nut-stack" key={index} disabled={busy || scanning}>
              <div className="nut-row">
                <h3>Food {index + 1}</h3>
                {items.length > 1 && (
                  <button
                    aria-label={"Remove food " + (index + 1)}
                    type="button"
                    className="nut-danger"
                    onClick={() => setItems(items.filter((_, i) => i !== index))}
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </div>
              <Field
                label="Food name"
                placeholder="e.g. Chicken and rice"
                required
                maxLength={120}
                value={item.name}
                onChange={(e) => change(index, "name", e.target.value)}
              />
              <div className="nut-fields">
                <Field
                  label="Portion"
                  placeholder="e.g. 1 bowl"
                  maxLength={120}
                  value={item.portion}
                  onChange={(e) => change(index, "portion", e.target.value)}
                />
                <Field
                  label="Calories"
                  suffix="kcal"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={50000}
                  required
                  value={item.calories}
                  onChange={(e) => change(index, "calories", e.target.value)}
                />
              </div>
              <div className="nut-fields three">
                {macros.map((key) => (
                  <Field
                    key={key}
                    label={key[0].toUpperCase() + key.slice(1) + " (g)"}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={10000}
                    step="any"
                    placeholder="—"
                    value={item[key]}
                    onChange={(e) => change(index, key, e.target.value)}
                  />
                ))}
              </div>
            </fieldset>
          ))}
          <button
            type="button"
            disabled={busy || scanning || items.length >= 30}
            className="nut-action"
            onClick={() => setItems([...items, draft()])}
          >
            <Plus size={17} /> Add food
          </button>
          <label className="nut-label">
            Notes
            <textarea value={note} maxLength={1200} rows={2} onChange={(e) => setNote(e.target.value)} />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="nut-row">
            <h3>{format(items.reduce((sum, i) => sum + Number(i.calories), 0))} kcal</h3>
            <Button type="submit" loading={busy} disabled={scanning}>
              Save meal
            </Button>
          </div>
          {meal && (
            <button
              type="button"
              className="nut-danger"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Delete this meal from your diary?"))
                  void update(() => removeMeal(meal.id, day));
              }}
            >
              Delete meal
            </button>
          )}
        </form>
      </div>
    </>
  );
}
