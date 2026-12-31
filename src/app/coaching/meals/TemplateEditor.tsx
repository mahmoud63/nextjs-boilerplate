import { useState } from "react";
import { Check, Plus, Pencil, Trash2 } from "lucide-react";
import { Button, Field } from "@/components/ui";
import { categories, sumCalories } from "@/lib/nutrition/fields";
import { weekdays, type TemplateInput, type MealTemplate, type LibraryFood } from "@/lib/nutrition/library";
import { MealFields, RepeatDays, readMeal } from "@/app/nutrition/MealFields";
import s from "./meals.module.css";
import planner from "@/app/nutrition/planner.module.css";

type Props = {
  source?: MealTemplate;
  weekly: boolean;
  meals: MealTemplate[];
  pending: boolean;
  save: (value: TemplateInput) => void;
};
export default function TemplateEditor({ source, weekly, meals, pending, save }: Props) {
  const [name, setName] = useState(source?.name ?? "");
  const [items, setItems] = useState<LibraryFood[]>(source?.items ?? []);
  const [day, setDay] = useState(source?.items[0]?.weekday ?? 0);
  const [edit, setEdit] = useState<number | null>(null);
  const [preset, setPreset] = useState("");
  const [dirty, setDirty] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const current = items.filter((m) => m.weekday === day);
  const selected = edit !== null ? items[edit] : meals.find((t) => t.id === preset)?.items[0];
  function reset() {
    setDirty(false);
    setEdit(null);
    setPreset("");
    setError("");
    setVersion((v) => v + 1);
  }
  if (!weekly)
    return (
      <div className={s.split}>
        <section>
          <h2>{source ? "Edit meal" : "New meal"}</h2>
          <p className="nut-copy">
            Set a serving and its calories. You can reuse this meal in weekly templates and individual trainee
            plans.
          </p>
        </section>
        <form
          className="nut-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const food = readMeal(new FormData(e.currentTarget));
            save({ weekly: false, name: food.name, items: [{ ...food, weekday: 0 }] });
          }}
        >
          <MealFields editable={source?.items[0]} />
          <Button type="submit" loading={pending} icon={<Check size={16} />}>
            Save meal
          </Button>
        </form>
      </div>
    );
  return (
    <div className={planner.planner}>
      <div className={s.title} id="week-title">
        <Field
          label="Weekly plan name"
          maxLength={120}
          placeholder="e.g. High protein week"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          loading={pending}
          disabled={!name.trim() || !items.length || dirty}
          onClick={() => save({ name: name.trim(), weekly: true, items })}
        >
          Save week
        </Button>
      </div>
      <div className={planner.week}>
        {weekdays.map((label, i) => {
          const daily = items.filter((m) => m.weekday === i);
          return (
            <button
              key={label}
              disabled={pending}
              aria-label={label}
              aria-current={day === i ? "date" : undefined}
              onClick={() => {
                if (i === day) return;
                if (dirty && !window.confirm("Discard the unsaved meal and switch days?")) return;
                reset();
                setDay(i);
              }}
            >
              <span>{label}</span>
              <b>{daily.length || "–"}</b>
              <small>{daily.length ? sumCalories(daily).toLocaleString("en-US") : "–"}</small>
            </button>
          );
        })}
      </div>
      <div className={planner.summary}>
        <span>Meals and kcal per day</span>
        <span>{items.length} meals in this week</span>
      </div>
      <div className={s.split}>
        <section>
          <h2>
            {weekdays[day]} · {sumCalories(current)} kcal
          </h2>
          {!current.length && (
            <p className="nut-copy">Add a meal for this day. You can repeat it across the week.</p>
          )}
          {items.map(
            (m, i) =>
              m.weekday === day && (
                <div className={planner.item} key={i}>
                  <div>
                    <small>{m.category}</small>
                    <strong>{m.name}</strong>
                    <p>{m.portion}</p>
                  </div>
                  <b>{m.calories} kcal</b>
                  <button
                    aria-label={"Edit " + m.name}
                    disabled={pending || dirty}
                    onClick={() => {
                      setEdit(i);
                      setDirty(true);
                      setPreset("");
                      document.getElementById("template-meal")?.scrollIntoView({ block: "nearest" });
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    aria-label={"Remove " + m.name}
                    disabled={pending || dirty}
                    onClick={() => {
                      setItems(items.filter((_, j) => i !== j));
                      reset();
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ),
          )}
          <p className="nut-copy">
            Save the week when you’re done. This creates a private template with no calendar dates.
          </p>
        </section>
        <div id="template-meal" className={s.editor}>
          <h3>{edit !== null ? "Edit meal" : "Add a meal"}</h3>
          {edit === null && meals.length > 0 && (
            <label className="nut-label">
              Start from
              <select
                value={preset}
                disabled={pending}
                onChange={(e) => {
                  setPreset(e.target.value);
                  setDirty(!!e.target.value);
                  setVersion((v) => v + 1);
                }}
              >
                <option value="">Custom meal</option>
                {meals.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.items[0].calories} kcal
                  </option>
                ))}
              </select>
            </label>
          )}
          <form
            className="nut-stack"
            key={version + "-" + edit}
            onChange={() => setDirty(true)}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const food = readMeal(form);
              const updated =
                edit !== null
                  ? items.map((m, i) => (i === edit ? { ...food, weekday: day } : m))
                  : [
                      ...items,
                      ...[day, ...form.getAll("repeat").map(Number)].map((weekday) => ({ ...food, weekday })),
                    ];
              if (updated.length > 70) {
                setError("Save up to 70 meals in a week.");
                return;
              }
              setItems(updated);
              reset();
              if (window.matchMedia("(max-width:800px)").matches)
                document.getElementById("week-title")?.scrollIntoView({ block: "start" });
            }}
          >
            <MealFields
              editable={selected}
              category={categories.find((c) => !current.some((m) => m.category === c)) ?? "Snack"}
            />
            {edit === null && (
              <RepeatDays
                current={String(day)}
                days={weekdays.map((label, i) => ({ label, value: String(i) }))}
              />
            )}
            {error && <p role="alert">{error}</p>}
            <div className={s.buttons}>
              <Button type="submit" icon={<Plus size={16} />} disabled={pending}>
                {edit !== null ? "Update meal" : "Add to week"}
              </Button>
              {dirty && (
                <Button type="button" variant="secondary" onClick={reset}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
