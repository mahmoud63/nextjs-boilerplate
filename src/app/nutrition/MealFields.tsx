import { Field } from "@/components/ui";
import { categories, type Food } from "@/lib/nutrition/fields";
import type { MealInput } from "@/lib/nutrition/plans";
import s from "./planner.module.css";

export function readMeal(form: FormData): MealInput {
  return {
    name: String(form.get("name")).trim(),
    portion: String(form.get("portion")).trim(),
    category: form.get("category") as MealInput["category"],
    calories: Number(form.get("calories")),
    protein: form.get("protein") ? Number(form.get("protein")) : null,
  };
}
type Defaults = Pick<Food, "name" | "calories" | "portion"> & { category: string; protein?: number | null };
export function MealFields({
  editable,
  category = "Breakfast",
}: {
  editable?: Defaults | null;
  category?: string;
}) {
  return (
    <>
      {" "}
      <label className="nut-label">
        Meal type
        <select name="category" defaultValue={editable?.category ?? category}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <Field
        label="Meal name"
        name="name"
        required
        pattern=".*[^ ].*"
        maxLength={120}
        placeholder="Chicken and rice"
        defaultValue={editable?.name}
      />
      <Field
        label="Portion (optional)"
        name="portion"
        maxLength={120}
        placeholder="1 bowl"
        defaultValue={editable?.portion}
      />
      <div className="nut-fields">
        <Field
          label="Calories (kcal)"
          required
          min={1}
          max={50000}
          type="number"
          inputMode="numeric"
          name="calories"
          defaultValue={editable?.calories}
        />
        <Field
          label="Protein (g)"
          name="protein"
          type="number"
          inputMode="decimal"
          min={0}
          max={10000}
          step="any"
          placeholder="Optional"
          defaultValue={editable?.protein ?? ""}
        />
      </div>
    </>
  );
}
export function RepeatDays({ days, current }: { days: { value: string; label: string }[]; current: string }) {
  return (
    <fieldset>
      <legend>Repeat on other days</legend>
      <div className={s.repeat}>
        {days.map((d) => (
          <label key={d.value}>
            <input
              type="checkbox"
              name="repeat"
              value={d.value}
              disabled={current === d.value}
              defaultChecked={current === d.value}
            />
            <span>{d.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
