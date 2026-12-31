"use client";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, KeyRound, RefreshCw, Search, UserRoundPlus } from "lucide-react";
import { Button } from "@/components/ui";
import { dayLabel, localDay } from "@/lib/nutrition/fields";
import { assignRoutine, changeCode, checkCode, coachCalories, connectCoach, disconnect } from "./actions";
import s from "./coaching.module.css";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
function useRequest() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  function run<T>(work: () => Promise<Result<T>>, done?: (data: T) => void) {
    setError("");
    setMessage("");
    start(async () => {
      try {
        const result = await work();
        // Keep confirmations and refreshed server data in the same React transition.
        start(() => {
          if (!result.ok) setError(result.error);
          else if (done) done(result.data);
          else if (typeof result.data === "string") setMessage(result.data);
        });
      } catch {
        setError("Connection interrupted. Refresh before trying again.");
      }
    });
  }
  const feedback = error ? (
    <p role="alert" className={s.error}>
      {error}
    </p>
  ) : message ? (
    <p role="status" className={s.notice}>
      {message}
    </p>
  ) : null;
  return { pending, run, feedback, setError, setMessage };
}

export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
  return null;
}

export function Invite({ code, name }: { code: string | null; name: string }) {
  const { run, pending, feedback, setError, setMessage } = useRequest();
  const [confirm, setConfirm] = useState<"rotate" | "disable" | null>(null);
  const formatted = code?.match(/.{4}/g)?.join("-") ?? "";
  const [copied, setCopied] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(formatted);
      setTimeout(() => setCopied(""), 2200);
      setError("");
    } catch {
      setError("Select the code and copy it manually.");
    }
  }
  return (
    <div className={s.stack}>
      <p className="section-label">As a coach</p>
      <h2>Invite trainees</h2>
      <p>
        Share your code with each trainee. They’ll see <strong>{name}</strong> before they choose to share
        their data.
      </p>
      {!code ? (
        <Button icon={<KeyRound size={18} />} loading={pending} onClick={() => run(() => changeCode(null))}>
          Create coach code
        </Button>
      ) : (
        <>
          <div className={s.code}>
            <code>{formatted}</code>
            <Button
              disabled={pending}
              onClick={copy}
              icon={copied === formatted ? <Check size={17} /> : <Copy size={17} />}
            >
              {copied === formatted ? "Copied" : "Copy code"}
            </Button>
          </div>
          {!confirm ? (
            <div className={s.row}>
              <button
                disabled={pending}
                className={s.small}
                onClick={() => {
                  setConfirm("rotate");
                  setMessage("");
                }}
              >
                Replace code
              </button>
              <button
                disabled={pending}
                className={s.small}
                onClick={() => {
                  setConfirm("disable");
                  setMessage("");
                }}
              >
                Turn off invites
              </button>
            </div>
          ) : (
            <>
              <p>This code will stop working. Existing trainees stay connected.</p>
              <div className={s.row}>
                <Button variant="secondary" disabled={pending} onClick={() => setConfirm(null)}>
                  Cancel
                </Button>
                <Button
                  loading={pending}
                  onClick={() =>
                    run(
                      () => changeCode(code, confirm === "disable"),
                      (message) => {
                        setConfirm(null);
                        setMessage(message);
                      },
                    )
                  }
                >
                  {confirm === "disable" ? "Disable code" : "Create new code"}
                </Button>
              </div>
            </>
          )}
        </>
      )}
      {feedback}
    </div>
  );
}

export function Join() {
  const [input, setInput] = useState("");
  const [coach, setCoach] = useState<{ code: string; name: string } | null>(null);
  const { run, pending, feedback, setError } = useRequest();
  useEffect(() => {
    if (coach && window.matchMedia("(max-width: 800px)").matches) {
      document.getElementById("my-coach")?.scrollIntoView({ block: "start" });
    }
  }, [coach]);
  return (
    <div className={s.stack}>
      {!coach ? (
        <form
          className={s.stack}
          onSubmit={(e) => {
            e.preventDefault();
            run(() => checkCode(input), setCoach);
          }}
        >
          <p>Got a code? Check who it belongs to and review what you’ll share.</p>
          <label>
            Coach code
            <input
              value={input}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Paste your code"
              maxLength={48}
              required
              disabled={pending}
              onChange={(e) => {
                setInput(e.target.value);
                setError("");
              }}
            />
          </label>
          <Button type="submit" variant="secondary" icon={<UserRoundPlus size={17} />} loading={pending}>
            Check code
          </Button>
        </form>
      ) : (
        <>
          <h3>Share with {coach.name}?</h3>
          <p>
            This coach can see your name, past and future workouts, saved training report, active routine,
            meals, calorie targets and InBody measurements.
          </p>
          <p>
            They can plan meals, add routines, start a new cycle and edit your calorie targets. Your meal
            notes, device details and API key stay private.
          </p>
          <p>You can have one coach at a time. Disconnect here to stop future access.</p>
          <div className={s.row}>
            <Button loading={pending} onClick={() => run(() => connectCoach({ ...coach, consent: true }))}>
              Connect &amp; share
            </Button>
            <Button
              disabled={pending}
              variant="ghost"
              onClick={() => {
                setCoach(null);
                setError("");
              }}
            >
              Cancel
            </Button>
          </div>
        </>
      )}
      {feedback}
    </div>
  );
}

export function Disconnect({
  link,
  name,
  asCoach = false,
}: {
  link: string;
  name: string;
  asCoach?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const router = useRouter();
  const { run, pending, feedback } = useRequest();
  if (!confirm)
    return (
      <button className={s.small} onClick={() => setConfirm(true)}>
        {asCoach ? "Remove trainee" : "Disconnect coach"}
      </button>
    );
  return (
    <div className={s.stack}>
      <p>
        Disconnect from <strong>{name}</strong>? Sharing stops immediately. Routines, logs and calorie targets
        stay with the trainee.
      </p>
      <div className={s.row}>
        <Button disabled={pending} variant="secondary" onClick={() => setConfirm(false)}>
          Cancel
        </Button>
        <Button
          variant="danger"
          loading={pending}
          onClick={() =>
            run(
              () => disconnect(link),
              () => router.replace("/coaching"),
            )
          }
        >
          Disconnect
        </Button>
      </div>
      {feedback}
    </div>
  );
}

type Person = { link: string; name: string; active: boolean; plan?: string; last?: string; date: string };
export function RefreshButton() {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <button className={s.small} disabled={busy} onClick={() => start(() => router.refresh())}>
      <RefreshCw size={15} className={busy ? "animate-spin" : ""} /> {busy ? "Refreshing" : "Refresh"}
    </button>
  );
}

export function Roster({ people }: { people: Person[] }) {
  const [query, setQuery] = useState("");
  const visible = people.filter((t) => t.name.toLowerCase().includes(query.toLowerCase().trim()));
  return (
    <div className={s.roster}>
      <div className={s.spread}>
        <h2>
          Trainees <em>{people.length}</em>
        </h2>
        <RefreshButton />
      </div>
      {people.length > 1 && (
        <div className={s.search}>
          <Search size={17} />
          <input
            type="search"
            aria-label="Search trainees"
            placeholder="Search by name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}
      {!visible.length ? (
        <p className={s.empty}>
          {people.length ? "No matching trainees." : "Trainees appear here once they accept your code."}
        </p>
      ) : (
        visible.map((t) =>
          t.active ? (
            <div className={s.member} key={t.link}>
              <Link href={"/coaching/" + t.link} prefetch={false} className={s.person}>
                <span>{t.name.slice(0, 1).toUpperCase()}</span>
                <div>
                  <strong>{t.name}</strong>
                  <p>{t.plan || "No active routine"}</p>
                </div>
                <div>
                  <p>{t.last || "Joined"}</p>
                  <strong>{dayLabel(t.date, { month: "short", day: "numeric" })}</strong>
                </div>
                <ArrowUpRight size={19} />
              </Link>
              <Link
                className="nut-action"
                prefetch={false}
                aria-label={"Meal plan for " + t.name}
                href={"/coaching/meals?link=" + t.link}
              >
                Meal plan <ArrowUpRight size={15} />
              </Link>
            </div>
          ) : (
            <div className={s.stack} key={t.link}>
              <p>{t.name} · Inactive account</p>
              <Disconnect link={t.link} name={t.name} asCoach />
            </div>
          ),
        )
      )}
    </div>
  );
}

type Connection = { link: string; revision: number };

// The native select can be changed while a streamed page is still hydrating.
// Wait for React to handle changes before enabling the confirmation flow.
const noSubscription = () => () => {};
export function Assign({
  plans,
  person,
  connection,
  active,
}: {
  connection: Connection;
  person: string;
  active: boolean;
  plans: { id: string; name: string; days: string[] }[];
}) {
  const ready = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const [sourceId, setId] = useState("");
  const [activate, setActivate] = useState(true);
  const { run, pending, feedback, setMessage, setError } = useRequest();
  const selected = plans.find((p) => p.id === sourceId);
  return (
    <div className={s.stack}>
      <p className="section-label">Routine</p>
      <h2>Assign a plan</h2>
      {plans.length ? (
        <label>
          Your routines
          <select
            disabled={!ready || pending}
            value={sourceId}
            onChange={(e) => {
              setId(e.target.value);
              setMessage("");
              setError("");
            }}
          >
            <option value="">Choose a routine</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name} · {plan.days.length} {plan.days.length === 1 ? "day" : "days"}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>Add exercises to a routine before assigning it.</p>
      )}
      {selected && (
        <>
          <ol>
            {selected.days.map((d, i) => (
              <li key={i}>
                {i + 1}. {d}
              </li>
            ))}
          </ol>
          <p>
            {person} gets a separate copy with exercise targets and notes. Uploaded media and reference links
            stay in your library.
          </p>
          {active && (
            <label>
              When to start
              <select
                disabled={pending}
                value={activate ? "now" : "later"}
                onChange={(e) => setActivate(e.target.value === "now")}
              >
                <option value="now">Start now</option>
                <option value="later">Add to library only</option>
              </select>
            </label>
          )}
          {activate && (
            <p className={s.notice}>
              This starts a new cycle for {person}. Their previous plan and workout history stay saved.
            </p>
          )}
          <Button
            loading={pending}
            onClick={() =>
              run(
                () => assignRoutine({ ...connection, sourceId, activate }),
                (message) => {
                  setId("");
                  setMessage(message);
                },
              )
            }
          >
            {activate ? "Assign and start" : "Add to library"}
          </Button>
        </>
      )}
      {feedback}
      <Link className={s.small} href="/routines">
        Manage my routines <ArrowUpRight size={15} />
      </Link>
    </div>
  );
}

export function Goal({
  connection,
  day,
  target,
  singleDay,
  name,
}: {
  connection: Connection;
  day: string;
  target: number | null;
  singleDay: boolean;
  name: string;
}) {
  const { run, pending, feedback, setError, setMessage } = useRequest();
  return (
    <form
      className={s.stack}
      onChange={() => {
        setError("");
        setMessage("");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        run(() =>
          coachCalories({
            ...connection,
            day,
            calories: Number(data.get("calories")),
            singleDay: data.get("scope") === "once",
          }),
        );
      }}
    >
      <p className="section-label">Nutrition</p>
      <h2>Calorie target</h2>
      <p>
        Set a goal for <strong>{name}</strong> on{" "}
        {dayLabel(day, { month: "long", day: "numeric", year: "numeric" })}.
      </p>
      <label>
        Daily calories (kcal)
        <input
          name="calories"
          required
          type="number"
          inputMode="numeric"
          min="1"
          max="50000"
          step="1"
          defaultValue={target ?? ""}
          disabled={pending}
        />
      </label>
      <label>
        Apply to
        <select disabled={pending} name="scope" defaultValue={singleDay ? "once" : "daily"}>
          <option value="daily">This date and onward</option>
          <option value="once">This date only</option>
        </select>
      </label>
      <p>Future scheduled targets and one-day exceptions still apply.</p>
      <Button type="submit" loading={pending}>
        Save target
      </Button>
      {feedback}
    </form>
  );
}

export function PickDate({ day }: { day: string }) {
  const router = useRouter();
  const go = (to: string) => {
    if (to) router.push("?tab=meals&day=" + to, { scroll: false });
  };
  return (
    <div className={s.row}>
      <input
        type="date"
        value={day}
        min="1900-01-01"
        max="9999-12-31"
        aria-label="Meal date"
        onChange={(e) => go(e.target.value)}
      />
      <button className={s.small} onClick={() => go(localDay())}>
        Today
      </button>
    </div>
  );
}

export function MealsLink({ selected }: { selected: boolean }) {
  const today = useSyncExternalStore(noSubscription, localDay, () => "");
  return (
    <Link
      aria-current={selected ? "page" : undefined}
      href={today ? "?tab=meals&day=" + today : "?tab=meals"}
      prefetch={false}
      scroll={false}
    >
      Meals
    </Link>
  );
}
