import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import prisma from "@/lib/db";
import { workoutStatus } from "@/lib/workoutStatus";
import { describeSetLoose } from "@/lib/exerciseTypes";
import { latestReview } from "@/lib/training/store";
import { nextLabel } from "@/lib/training/analysis";
import { sharedMeasurements } from "@/lib/coaching/access";
import { diary } from "@/lib/nutrition/diary";
import { dayLabel, groups, sumCalories, shiftDay } from "@/lib/nutrition/fields";
import { Assign, Goal, PickDate } from "../Controls";
import s from "../coaching.module.css";

type Member = { userId: string; name: string; connection: { link: string; revision: number } };
const date = (d: string) => dayLabel(d, { month: "short", day: "numeric", year: "numeric" });
function Pager({ tab, page, older }: { tab: "training" | "inbody"; page: number; older: boolean }) {
  if (!page && !older) return null;
  return (
    <div className={s.spread}>
      {page > 0 ? (
        <Link className={s.small} prefetch={false} href={"?tab=" + tab + "&page=" + (page - 1)}>
          <ArrowLeft size={16} /> Newer
        </Link>
      ) : (
        <span />
      )}
      {older && (
        <Link className={s.small} prefetch={false} href={"?tab=" + tab + "&page=" + (page + 1)}>
          Older <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}

export async function Training({
  userId,
  coachId,
  name,
  connection,
  page,
}: Member & { page: number; coachId: string }) {
  const [plan, routines, logs] = await Promise.all([
    prisma.routineProfile.findFirst({
      where: { userId, isActive: true },
      select: {
        name: true,
        activatedAt: true,
        routineDays: {
          where: { userId },
          orderBy: { dayNumber: "asc" },
          select: {
            dayName: true,
            exerciseIds: true,
            isRestDay: true,
            exercises: {
              where: { userId },
              select: { id: true, name: true, type: true, sets: true, reps: true, targetWeight: true },
            },
          },
        },
      },
    }),
    prisma.routineProfile.findMany({
      where: { userId: coachId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        routineDays: {
          where: { userId: coachId },
          orderBy: { dayNumber: "asc" },
          select: { dayName: true, isRestDay: true, exerciseIds: true },
        },
      },
    }),
    prisma.workoutSession.findMany({
      where: { userId, dayName: { not: "SYSTEM_CYCLE_MARKER" } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      skip: page * 10,
      take: 11,
      select: {
        date: true,
        dayName: true,
        status: true,
        exercises: { orderBy: { date: "asc" }, select: { exerciseName: true, sets: true } },
      },
    }),
  ]);
  const plans = routines
    .filter((p) => p.routineDays.some((d) => !d.isRestDay && d.exerciseIds.length))
    .map((p) => ({
      name: p.name,
      id: p.id,
      days: p.routineDays.map((d) =>
        d.isRestDay
          ? "Rest"
          : d.dayName +
            " · " +
            d.exerciseIds.length +
            (d.exerciseIds.length === 1 ? " exercise" : " exercises"),
      ),
    }));
  return (
    <div className={s.columns}>
      <section className={s.stack}>
        <div className={s.spread}>
          <p className="section-label">Active routine</p>
          <a className={s.jump} href="#assign">
            Assign a plan ↓
          </a>
        </div>
        {plan ? (
          <details className={s.detail}>
            <summary>
              <h2>{plan.name}</h2>
              <ChevronDown size={19} />
            </summary>
            {plan.routineDays.map((d, i) => (
              <div className={s.line} key={i}>
                <strong>
                  {d.dayName}
                  {d.isRestDay ? " · Rest" : ""}
                </strong>
                {!d.isRestDay &&
                  d.exerciseIds
                    .flatMap((id) => d.exercises.filter((ex) => ex.id === id))
                    .map((ex, j) => (
                      <p key={j}>
                        {ex.name} · {ex.sets} × {ex.reps}
                        {ex.type === "TIMED" && /^\d+$/.test(ex.reps) ? " sec" : ""}
                        {ex.targetWeight
                          ? " · " + ex.targetWeight + (/^\d+(\.\d+)?$/.test(ex.targetWeight) ? " kg" : "")
                          : ""}
                      </p>
                    ))}
              </div>
            ))}
          </details>
        ) : (
          <p>No active routine.</p>
        )}
        <h2 className="mt-5">Workout log</h2>
        {!logs.length && <p className={s.empty}>No workouts logged here yet.</p>}
        {logs.slice(0, 10).map((session, i) => {
          const exercises = session.exercises.filter((e) => !e.exerciseName.startsWith("SYSTEM_"));
          const status = workoutStatus(session, plan);
          const count = exercises.reduce((n, e) => n + e.sets.length, 0);
          return (
            <details className={s.detail} key={i + "-" + session.date.toISOString()} open={i === 0}>
              <summary>
                <div>
                  <p>
                    {date(session.date.toISOString())} ·{" "}
                    {status === "SKIPPED"
                      ? "Skipped"
                      : status === "COMPLETED"
                        ? "Completed"
                        : plan?.activatedAt && session.date < plan.activatedAt
                          ? "Logged"
                          : "In progress"}
                  </p>
                  <h3>{session.dayName}</h3>
                </div>
                <span>
                  {count} {count === 1 ? "set" : "sets"}
                </span>
                <ChevronDown size={18} />
              </summary>
              {!exercises.length && <p className="pb-4">No sets recorded.</p>}
              {exercises.map((e, j) => (
                <div key={j} className={s.line}>
                  <strong>{e.exerciseName}</strong>
                  <div className={s.sets}>
                    {e.sets.map((set, k) => (
                      <span key={k}>{describeSetLoose(set)}</span>
                    ))}
                  </div>
                </div>
              ))}
            </details>
          );
        })}
        <Pager tab="training" page={page} older={logs.length > 10} />
      </section>
      <aside id="assign">
        <Assign person={name} active={!!plan} plans={plans} connection={connection} />
      </aside>
    </div>
  );
}

export async function Report({ userId }: { userId: string }) {
  const report = await latestReview(userId);
  if (!report)
    return (
      <div className={s.empty}>
        <h2>No saved report yet</h2>
        <p>When this trainee generates a training report in History, their latest review will appear here.</p>
      </div>
    );
  return (
    <div className={s.columns}>
      <section className={s.stack}>
        <p className="section-label">Gemini review · {date(report.generatedAt)}</p>
        <h2>
          {report.goal} · {report.weeks} weeks
        </h2>
        <p>{report.summary}</p>
        <h3 className="mt-4">Next session</h3>
        {report.exercises.map((e) => (
          <details key={e.ref} className={s.detail}>
            <summary>
              <strong>{e.name}</strong>
              <span>{nextLabel(e.decision, e.nextKg, e.kind)}</span>
              <ChevronDown size={18} />
            </summary>
            <div className={s.line}>
              <p>
                {e.muscle} · {e.sessions} {e.sessions === 1 ? "session" : "sessions"} · {e.setCount}{" "}
                {e.setCount === 1 ? "set" : "sets"}
              </p>
              {e.prior && <p>Previous · {e.prior}</p>}
              <p>Last · {e.last}</p>
              <p>{e.evidence}</p>
              <strong>{e.cue}</strong>
            </div>
          </details>
        ))}
        <p>Suggestions reflect the saved report. Review recent logs before changing a plan.</p>
      </section>
      <aside>
        <h2>Training priorities</h2>
        {report.priority.map((p, i) => (
          <div className={s.line} key={i}>
            <h3>
              {i + 1}. {report.exercises.find((e) => e.ref === p.ref)?.name}
            </h3>
            <p>{p.reason}</p>
            <p>
              <strong>Weeks 1–2</strong> · {p.action}
            </p>
            <p>
              <strong>Weeks 3–4</strong> · {p.checkpoint}
            </p>
          </div>
        ))}
      </aside>
    </div>
  );
}

export async function Meals({ userId, name, day, connection }: Member & { day: string }) {
  const log = await diary(userId, day);
  const total = sumCalories(log.meals.flatMap((m) => m.items));
  const max = Math.max(1, ...log.days.flatMap((d) => [d.total, d.target ?? 0]));
  const tomorrow = shiftDay(day, 1);
  return (
    <div className={s.columns}>
      <section className={s.stack}>
        <div className={s.spread}>
          <h2>Meal diary</h2>
          <PickDate day={day} />
        </div>
        <div className={s.spread}>
          <div className={s.total}>
            {total.toLocaleString("en-US")}{" "}
            <span>{log.target ? "/ " + log.target.toLocaleString("en-US") : ""} kcal</span>
          </div>
          <a className={s.jump} href="#target">
            Edit target ↓
          </a>
        </div>
        <p>
          {log.target
            ? Math.abs(log.target - total) +
              " kcal " +
              (total > log.target ? "over target" : "remaining") +
              (log.singleDay ? " · One-day target" : "")
            : "No target set for this day"}
        </p>
        <Link href={"/nutrition?view=plan&link="+connection.link+"&day="+day} className="nut-action">Plan meals for {name} <ArrowRight size={16}/></Link>
        <div className={s.week}>
          {log.days.map((d) => (
            <Link
              href={"?tab=meals&day=" + d.day}
              key={d.day}
              prefetch={false}
              scroll={false}
              aria-current={d.day === day ? "date" : undefined}
              title={d.day + " · " + d.total + " kcal"}
            >
              <strong>{d.count ? d.total : "–"}</strong>
              <span>
                <i style={{ height: (d.total * 100) / max + "%" }} />
              </span>
              {dayLabel(d.day, { weekday: "short" })}
            </Link>
          ))}
        </div>
        <div className={s.spread}>
          {day > "1900-01-01" ? (
            <Link
              className={s.small}
              scroll={false}
              prefetch={false}
              href={"?tab=meals&day=" + shiftDay(day, -1)}
            >
              <ArrowLeft size={15} /> Previous
            </Link>
          ) : (
            <span />
          )}
          <strong>{date(day)}</strong>
          {day < "9999-12-31" ? (
            <Link className={s.small} scroll={false} prefetch={false} href={"?tab=meals&day=" + tomorrow}>
              Next <ArrowRight size={15} />
            </Link>
          ) : (
            <span />
          )}
        </div>
        {log.planned.length>0&&<p>{log.planned.filter(m=>m.logged).length} of {log.planned.length} planned meals logged · {sumCalories(log.planned)} kcal planned</p>}
        {!log.meals.length && <p className={s.empty}>No meals logged for this date.</p>}
        {log.meals.map((m, i) => (
          <div key={i} className={s.line}>
            <div className={s.spread}>
              <h3>{m.category}</h3>
              <strong>{sumCalories(m.items)} kcal</strong>
            </div>
            {m.items.map((f, j) => (
              <div key={j} className={s.spread}>
                <div>
                  <strong>{f.name}</strong>
                  <p>{f.portion}</p>
                  <p>
                    {[
                      ["Protein", f.protein],
                      ["Carbs", f.carbs],
                      ["Fat", f.fat],
                    ]
                      .filter(([, v]) => v != null)
                      .map(([k, v]) => k + " " + v + " g")
                      .join(" · ")}
                  </p>
                </div>
                <p>{f.calories} kcal</p>
              </div>
            ))}
          </div>
        ))}
      </section>
      <aside id="target">
        <Goal
          key={day}
          day={day}
          target={log.target}
          singleDay={log.singleDay}
          connection={connection}
          name={name}
        />
      </aside>
    </div>
  );
}

export async function InBody({ userId, page }: { userId: string; page: number }) {
  const [entry, prior] = await prisma.bodyReport.findMany({
    where: { userId },
    orderBy: { measuredAt: "desc" },
    skip: page,
    take: 2,
    select: { measuredAt: true, fields: true },
  });
  if (!entry)
    return (
      <div className={s.empty}>
        <h2>No InBody results</h2>
        <p>Saved measurements will appear here.</p>
        <Pager tab="inbody" page={page} older={false} />
      </div>
    );
  const current = sharedMeasurements(entry.fields);
  const previous = sharedMeasurements(prior?.fields);
  return (
    <section className={s.stack}>
      <p className="section-label">{page ? "Earlier scan" : "Latest scan"}</p>
      <h2>
        {date(entry.measuredAt)} · {entry.measuredAt.slice(11, 16)}
      </h2>
      {prior && (
        <p>
          Changes since {date(prior.measuredAt)} · {prior.measuredAt.slice(11, 16)}
        </p>
      )}
      <Pager tab="inbody" page={page} older={!!prior} />
      <div className={s.readings}>
        {groups.map((group) => {
          const fields = group.fields.filter((m) => current[m.key] != null);
          return fields.length ? (
            <div key={group.title}>
              <h3>{group.title}</h3>
              <dl>
                {fields.map(({ key, label, unit }) => {
                  const value = current[key],
                    last = previous[key];
                  const delta =
                    typeof value === "number" && typeof last === "number"
                      ? Number((value - last).toFixed(2))
                      : null;
                  return (
                    <div key={key}>
                      <dt>{label}</dt>
                      <dd>
                        {value} {unit}
                        {delta !== null && delta !== 0 && (
                          <small>
                            {delta > 0 ? "+" : ""}
                            {delta}
                          </small>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          ) : null;
        })}
      </div>
    </section>
  );
}
