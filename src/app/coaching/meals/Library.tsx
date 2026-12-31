import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowLeft, CalendarDays, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button, Field } from "@/components/ui";
import { dayLabel, localDay, shiftDay, sumCalories } from "@/lib/nutrition/fields";
import { weekStart, type PlannerPerson } from "@/lib/nutrition/plans";
import { daySchema } from "@/lib/nutrition/validate";
import { weekdays, type LibraryCommand, type MealTemplate } from "@/lib/nutrition/library";
import { RepeatDays } from "@/app/nutrition/MealFields";
import { updateLibrary } from "./actions";
import TemplateEditor from "./TemplateEditor";
import s from "./meals.module.css";

type Props = {
  templates: MealTemplate[];
  people: PlannerPerson[];
  person?: PlannerPerson;
  day: string;
  assigned: (recipient: PlannerPerson, day: string, message: string) => void;
};
type Screen =
  | { kind: "edit"; weekly: boolean; source?: MealTemplate }
  | { kind: "assign" | "remove"; source: MealTemplate }
  | null;
const reference = (t: MealTemplate) => ({ id: t.id, revision: t.revision });

export default function Library({ templates, day, people, person, assigned }: Props) {
  const [screen, setScreen] = useState<Screen>(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  function show(next: Screen) {
    setScreen(next);
    setMessage("");
    setError("");
    window.scrollTo(0, 0);
  }
  function run(command: LibraryCommand) {
    if (pending) return;
    setError("");
    setMessage("");
    start(async () => {
      try {
        const result = await updateLibrary(command);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        if (command.kind === "assign") {
          const recipient = people.find((p) => p.link === command.link);
          if (recipient) assigned(recipient, result.focusDay ?? command.day, result.message);
        } else {
          show(null);
          setQuery("");
          setMessage(result.message);
        }
      } catch {
        setError("Connection interrupted. Refresh before trying again.");
      }
    });
  }
  const matches = templates.filter((t) =>
    [t.name, ...t.items.map((m) => m.name)].some((n) => n.toLowerCase().includes(query.toLowerCase().trim())),
  );
  const active = screen?.source;
  if (screen)
    return (
      <>
        <button className="nut-action" disabled={pending} onClick={() => show(null)}>
          <ArrowLeft size={16} /> All saved meals and weeks
        </button>
        {screen.kind === "edit" ? (
          <TemplateEditor
            weekly={screen.weekly}
            source={active}
            meals={templates.filter((t) => !t.weekly)}
            pending={pending}
            save={(value) => run({ kind: "save", value, ref: active ? reference(active) : undefined })}
          />
        ) : screen.kind === "remove" ? (
          <>
            <h2>Delete {screen.source.name}?</h2>
            <p className="nut-copy">
              This removes the library item. Meals already assigned to trainees stay in their plans.
            </p>
            <div className={s.buttons}>
              <Button variant="secondary" disabled={pending} onClick={() => show(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={pending}
                onClick={() => run({ kind: "remove", ref: reference(screen.source) })}
              >
                Delete from library
              </Button>
            </div>
          </>
        ) : (
          <Assignment
            source={screen.source}
            day={day}
            person={person}
            people={people}
            pending={pending}
            run={run}
          />
        )}
        {error && <div role="alert">{error}</div>}
      </>
    );
  return (
    <>
      <div className={s.description}>
        <p>
          Only you can see this library. Assigned copies stay in each trainee’s plan when you edit or delete a
          template.
        </p>
        <div className={s.buttons}>
          <Button size="sm" icon={<Plus size={16} />} onClick={() => show({ kind: "edit", weekly: false })}>
            New meal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<CalendarDays size={16} />}
            onClick={() => show({ kind: "edit", weekly: true })}
          >
            New week
          </Button>
        </div>
      </div>
      {message && (
        <p role="status" className="nut-status">
          {message}
        </p>
      )}
      {!templates.length ? (
        <div className={s.empty}>
          <h2>Start your library</h2>
          <p>
            Save a single meal to reuse across several days, or build a weekly plan with meals for each day.
          </p>
        </div>
      ) : (
        <>
          <label className={s.search}>
            <Search size={18} />
            <input
              aria-label="Search library"
              type="search"
              placeholder="Search meals and weeks"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {!matches.length && <p>No meals or weeks match your search.</p>}
          {[true, false].map((weekly) => {
            const group = matches.filter((t) => t.weekly === weekly);
            return (
              group.length > 0 && (
                <section className={s.group} key={String(weekly)}>
                  <h2>
                    {weekly ? "Weekly plans" : "Saved meals"} <em>{group.length}</em>
                  </h2>
                  {group.map((t) => {
                    const meal = t.items[0];
                    return (
                      <div className={s.template} key={t.id}>
                        <div>
                          <strong>{t.name}</strong>
                          <p>
                            {weekly
                              ? t.items.length +
                                " meals · " +
                                new Set(t.items.map((m) => m.weekday)).size +
                                " days"
                              : [
                                  meal.category,
                                  meal.portion,
                                  meal.protein != null ? meal.protein + " g protein" : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                          </p>
                        </div>
                        <b>
                          {sumCalories(t.items).toLocaleString("en-US")} kcal{weekly ? " total" : ""}
                        </b>
                        <div className={s.buttons}>
                          <Button
                            size="sm"
                            variant="secondary"
                            aria-label={"Assign " + t.name}
                            onClick={() => show({ kind: "assign", source: t })}
                          >
                            Assign
                          </Button>
                          <button
                            className={s.icon}
                            aria-label={"Edit " + t.name}
                            onClick={() => show({ kind: "edit", weekly, source: t })}
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            className={s.icon}
                            aria-label={"Delete " + t.name}
                            onClick={() => show({ kind: "remove", source: t })}
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )
            );
          })}
        </>
      )}
    </>
  );
}

function Assignment({
  source,
  people,
  person,
  day,
  pending,
  run,
}: Omit<Props, "templates" | "assigned"> & {
  source: MealTemplate;
  pending: boolean;
  run: (command: LibraryCommand) => void;
}) {
  const [link, setLink] = useState(person?.link ?? "");
  const [date, setDate] = useState(day || localDay());
  const recipient = people.find((p) => p.link === link);
  const start = daySchema.safeParse(date).success ? weekStart(date) : "";
  const days = start
    ? weekdays
        .map((label, i) => ({ label, value: shiftDay(start, i) }))
        .filter((d) => !d.value.startsWith("+"))
    : [];
  return (
    <div className={s.split}>
      <section>
        <h2>{source.name}</h2>
        <p className="nut-copy">
          {source.weekly ? "Weekly plan" : "Single meal"} ·{" "}
          {sumCalories(source.items).toLocaleString("en-US")} kcal
        </p>
        {weekdays.map((label, i) => {
          const meals = source.items.filter((item) => item.weekday === i);
          return (
            meals.length > 0 && (
              <div className={s.preview} key={label}>
                {source.weekly && <h3>{days[i] ? dayLabel(days[i].value) : label}</h3>}
                {meals.map((m, j) => (
                  <div key={j}>
                    <span>
                      {m.category} · {m.name}
                      {m.portion ? " · " + m.portion : ""}
                    </span>
                    <b>{m.calories} kcal</b>
                  </div>
                ))}
              </div>
            )
          );
        })}
      </section>
      {!people.length ? (
        <p>
          To assign this plan,{" "}
          <Link className="nut-action" href="/coaching">
            connect a trainee
          </Link>{" "}
          first.
        </p>
      ) : (
        <form
          className="nut-stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (recipient && start)
              run({
                kind: "assign",
                ref: reference(source),
                day: date,
                link: recipient.link,
                repeat: new FormData(e.currentTarget).getAll("repeat").map(String),
              });
          }}
        >
          <h3>Assign a copy</h3>
          <label className="nut-label">
            Trainee
            <select value={link} onChange={(e) => setLink(e.target.value)} required disabled={pending}>
              <option value="">Select a trainee</option>
              {people.map((p) => (
                <option key={p.link} value={p.link}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <Field
            label={source.weekly ? "Choose a date in the target week" : "Meal date"}
            type="date"
            required
            min="1900-01-01"
            max="9999-12-31"
            disabled={pending}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {start &&
            (source.weekly ? (
              <strong>
                {dayLabel(start)} – {dayLabel(days.at(-1)!.value)}
              </strong>
            ) : (
              <RepeatDays key={date} current={date} days={days} />
            ))}
          <p>
            Existing meals stay in place. Identical meals are skipped. You can edit this copy after assigning
            it.
          </p>
          <Button type="submit" disabled={!recipient || !start} loading={pending}>
            {recipient ? "Assign to " + recipient.name : "Assign to trainee"}
          </Button>
        </form>
      )}
    </div>
  );
}
