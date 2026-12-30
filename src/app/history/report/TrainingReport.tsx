"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, useEffect } from "react";
import {
  ChevronLeft,
  ChevronDown,
  Settings2,
  ArrowUpRight,
  RefreshCw,
  ChartNoAxesCombined,
} from "lucide-react";
import { Button, ButtonLink, EmptyState } from "@/components/ui";
import { models, type GeminiOptions } from "@/lib/nutrition/fields";
import {
  goals,
  windows,
  goalText,
  nextLabel,
  muscleCoverage,
  sessionText,
  type Goal,
  type Snapshot,
} from "@/lib/training/analysis";
import type { SavedReview } from "@/lib/training/report";
import styles from "./report.module.css";

type Props = { options: GeminiOptions; initial: SavedReview | null; snapshot: Snapshot; signature: string };
const labels = {
  hold: "Hold",
  increase: "Increase",
  reduce: "Reduce",
  reps: "Build reps",
  repeat: "Repeat",
  review: "Check plan",
};
export default function TrainingReport({ options, initial, snapshot, signature }: Props) {
  const router = useRouter();
  const [navigating, changeWindow] = useTransition();
  const [review, setReview] = useState(initial);
  const [goal, setGoal] = useState<Goal>(initial?.goal ?? "Muscle growth");
  const [override, setOverride] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tried, setTried] = useState<string[]>([]);
  const { exercises, unlogged, weeks } = snapshot;
  const setCount = exercises.reduce((n, m) => n + m.sessions.reduce((a, s) => a + s.sets.length, 0), 0);
  const coverage = muscleCoverage(snapshot);
  const stale = review && (review.signature !== signature || review.goal !== goal);
  useEffect(() => {
    function reveal() {
      const hash = window.location.hash;
      if (!/^#movement-\d+$/.test(hash)) return;
      const item = document.getElementById(hash.slice(1));
      if (item instanceof HTMLDetailsElement) {
        item.open = true;
        item.scrollIntoView({ block: "start" });
      }
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);
  async function generate() {
    if (busy || navigating) return;
    setBusy(true);
    setError("");
    setTried([]);
    try {
      const response = await fetch("/api/training-report", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-training-report": "1" },
        body: JSON.stringify({ weeks, goal, signature, model: override || undefined }),
      });
      const result = await response.json();
      setTried(result.attempted ?? []);
      if (!response.ok || !result.review) {
        setError(result.error || "Report unavailable. Try another model.");
        return;
      }
      setReview(result.review);
      router.refresh();
      requestAnimationFrame(() => document.getElementById("review")?.scrollIntoView({ block: "start" }));
    } catch {
      setError("The request was interrupted. Check your connection and retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.bar}>
        <Link className="return-link" href="/history">
          <ChevronLeft size={16} /> History
        </Link>
        <Link className="nut-action" href="/settings#gemini">
          <Settings2 size={16} /> Gemini settings
        </Link>
      </div>
      <div className={styles.cover}>
        <p className="section-label">Next four weeks</p>
        <h1 className="feature-title">Training report</h1>
        <p>
          {exercises.length} {exercises.length === 1 ? "exercise" : "exercises"} · {setCount} logged{" "}
          {setCount === 1 ? "set" : "sets"} · Last {weeks} weeks
        </p>
      </div>
      <div className={styles.controls}>
        <label>
          Look back
          <select
            value={weeks}
            disabled={busy || navigating}
            onChange={(e) => {
              const next = e.target.value;
              changeWindow(() => router.replace("/history/report?weeks=" + next, { scroll: false }));
            }}
          >
            {windows.map((w) => (
              <option value={w} key={w}>
                {w} weeks
              </option>
            ))}
          </select>
        </label>
        <label>
          Training goal
          <select
            value={goal}
            disabled={busy || navigating}
            onChange={(e) => setGoal(e.target.value as Goal)}
          >
            {goals.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        {options.configured && (
          <label>
            Gemini model
            <select
              value={override}
              disabled={busy || navigating}
              onChange={(e) => setOverride(e.target.value)}
            >
              <option value="">
                Auto · {options.primary}
                {options.fallback ? " + fallback" : ""}
              </option>
              {[...new Set([options.primary, options.fallback, ...models])].filter(Boolean).map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        )}
        {options.configured ? (
          <Button
            disabled={!exercises.length || navigating}
            loading={busy}
            onClick={generate}
            icon={review ? <RefreshCw size={17} /> : <ChartNoAxesCombined size={18} />}
          >
            {busy ? "Reviewing sets…" : error ? "Retry report" : review ? "Update report" : "Generate report"}
          </Button>
        ) : (
          <ButtonLink href="/settings#gemini">
            Set up Gemini <ArrowUpRight size={16} />
          </ButtonLink>
        )}
      </div>
      <p className={styles.caption}>
        Generating sends the training data below and your goal to Google Gemini. It excludes your profile,
        photos, notes and InBody readings. Use a paid project for private data.{" "}
        {options.configured && !override && options.fallback
          ? "Auto can retry once with " + options.fallback + "."
          : ""}
      </p>
      {busy && (
        <p role="status" className={styles.notice}>
          Gemini is comparing your sets and preparing next-session targets…
        </p>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {tried.length > 1 && <p className={styles.caption}>Models tried · {tried.join(" → ")}</p>}
      {!exercises.length ? (
        <EmptyState
          title="No sets in this period"
          message="Choose a longer window or log a workout to start your report."
          action={<ButtonLink href="/">Go to training</ButtonLink>}
        />
      ) : (
        <details className={styles.preview} open={!review}>
          <summary>
            Review the workout data <ChevronDown size={18} />
          </summary>
          <p>
            Sessions are listed newest first. Loads are in kg. For bodyweight work only added weight is
            counted.
          </p>
          {exercises.map((m) => (
            <details key={m.ref}>
              <summary>
                <span>
                  {m.name} <small>{m.muscle || "Muscle unspecified"}</small>
                </span>
                <span>
                  {m.sessions.length} {m.sessions.length === 1 ? "session" : "sessions"}{" "}
                  <ChevronDown size={16} />
                </span>
              </summary>
              <p>Current target · {goalText(m)}</p>
              {m.sessions.map((s, i) => (
                <div key={i} className={styles.sets}>
                  <time>{s.day}</time>
                  <span>{sessionText(s, m.kind)}</span>
                </div>
              ))}
              <p>{m.evidence}</p>
            </details>
          ))}
          {unlogged.length > 0 && (
            <p>
              <b>Planned with no logged sets</b> ·{" "}
              {unlogged.map((m) => m.name + (m.muscle ? " (" + m.muscle + ")" : "")).join(", ")}
            </p>
          )}
        </details>
      )}
      {review && (
        <section id="review" className={styles.results}>
          {stale && (
            <p className={styles.notice}>
              This saved report uses different workout data or settings. Update to include the current
              selection.
            </p>
          )}
          <p className={styles.caption}>
            {review.model} · {review.generatedAt.slice(0, 10)} · {review.weeks} weeks reviewed · {review.goal}
          </p>
          <p className={styles.lead}>{review.summary}</p>
          <div className={styles.columns}>
            <section>
              <h2 className="subhead">Training priorities</h2>
              <p className={styles.caption}>
                These are patterns in the log. Low coverage alone can’t establish muscle weakness.
              </p>
              {review.priority.map((p, i) => {
                const movement = review.exercises.find((m) => m.ref === p.ref);
                if (!movement) return null;
                return (
                  <article key={p.ref} className={styles.focus}>
                    <a href={"#movement-" + movement.ref}>
                      <em>0{i + 1}</em>
                      <span>{movement.muscle || movement.name}</span>
                      <ArrowUpRight size={18} />
                    </a>
                    <p className={styles.caption}>
                      {movement.name} · {movement.setCount} sets in {movement.sessions}{" "}
                      {movement.sessions === 1 ? "session" : "sessions"}
                    </p>
                    <p>{p.reason}</p>
                    <dl>
                      <dt>Weeks 1–2</dt>
                      <dd>{p.action}</dd>
                      <dt>Weeks 3–4</dt>
                      <dd>{p.checkpoint}</dd>
                    </dl>
                  </article>
                );
              })}
            </section>
            <section>
              <h2 className="subhead">Next session</h2>
              <p className={styles.caption}>
                Suggested loads use your logged units and leave your routine unchanged. Keep the current load
                if form or readiness is uncertain.
              </p>
              {review.exercises.map((m) => (
                <details key={m.ref} className={styles.lift} id={"movement-" + m.ref}>
                  <summary>
                    <span>
                      <strong>{m.name}</strong>
                      <small>
                        {m.muscle ? m.muscle + " · " : ""}
                        {m.target}
                      </small>
                    </span>
                    <span>
                      <strong>{nextLabel(m.decision, m.nextKg, m.kind)}</strong>
                      <small>{labels[m.decision]}</small>
                    </span>
                    <ChevronDown size={17} />
                  </summary>
                  <p>{m.cue}</p>
                  <div className={styles.sets}>
                    <b>Last session</b>
                    <span>{m.last}</span>
                  </div>
                  {m.prior && (
                    <div className={styles.sets}>
                      <b>Previous</b>
                      <span>{m.prior}</span>
                    </div>
                  )}
                  <p className={styles.caption}>{m.evidence}</p>
                </details>
              ))}
            </section>
          </div>
        </section>
      )}
      {coverage.length > 0 && (
        <section className={styles.coverage}>
          <h2 className="subhead">Muscle coverage</h2>
          <p className={styles.caption}>
            Logged sets and distinct training days by target muscle over the selected {weeks} weeks. Zero
            means a planned area has no recorded sets.
          </p>
          {coverage.map((group) => (
            <div key={group.label}>
              <strong>{group.label}</strong>
              <span>
                <i style={{ width: (group.sets / Math.max(1, coverage[0].sets)) * 100 + "%" }} />
              </span>
              <small>
                {group.sets} {group.sets === 1 ? "set" : "sets"} · {group.days}{" "}
                {group.days === 1 ? "day" : "days"}
              </small>
            </div>
          ))}
        </section>
      )}
      <details className={styles.method}>
        <summary>
          How suggested weights work <ChevronDown size={16} />
        </summary>
        <p>
          Gemini picks from options calculated for each movement. For a rep range, an increase requires
          reaching the top on all planned sets in two recent sessions at the same weight. A fixed target
          requires at least one extra rep per set. The app caps increases at 5% and uses half-kilo steps.
          Repeated misses can open a lighter option.
        </p>
        <p>
          Mixed loads keep their set pattern. Exercises without a reliable match stay unscored. Changes are
          suggestions only. Check equipment increments and adjust for comfort and form.
        </p>
        <a href="https://pubmed.ncbi.nlm.nih.gov/11828249/" target="_blank" rel="noreferrer">
          ACSM guidance on progression ↗
        </a>
      </details>
    </div>
  );
}
