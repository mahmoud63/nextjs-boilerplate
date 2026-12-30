"use client";

import { useState } from "react";
import { ArrowLeft, Download, PenLine, Plus, ScanLine } from "lucide-react";
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Button, Field } from "@/components/ui";
import {
  dayLabel,
  groups,
  metrics,
  numericMetrics,
  regions,
  referenceMetrics,
  type BodyEntry,
  type GeminiOptions,
  type ReportFields,
} from "@/lib/nutrition/fields";
import { chartMargin, gridProps, tooltipProps, xAxisProps, yAxisProps } from "@/lib/chartTheme";
import { removeReport, saveReport } from "./actions";
import ScanPhoto from "./ScanPhoto";

type Props = {
  reports: BodyEntry[];
  setReports: (reports: BodyEntry[]) => void;
  options: GeminiOptions;
  reviewGoal: (value: number) => void;
};
const num = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 3 });
const delta = (value: number) => (value > 0 ? "+" : "") + num(value);
const stampLabel = (stamp: string) =>
  dayLabel(stamp, { day: "numeric", month: "short", year: "numeric" }) + " · " + stamp.slice(11);

export default function InBody({ reports, setReports, options, reviewGoal }: Props) {
  const [selected, setSelected] = useState("");
  const [editor, setEditor] = useState<BodyEntry | "new" | null>(null);
  function showEditor(value: BodyEntry | "new" | null) {
    window.scrollTo(0, 0);
    setEditor(value);
  }
  const [key, setKey] = useState("weight");
  const index = Math.max(
    0,
    reports.findIndex((r) => r.id === selected),
  );
  const report = reports[index];
  const previous = reports[index + 1];
  const fields = report?.fields ?? {};
  const available = numericMetrics.filter((m) => fields[m.key] != null && !/(Min|Max)$/.test(m.key));
  const metric = available.find((m) => m.key === key) ?? available[0];
  const series = metric
    ? reports
        .slice(index)
        .reverse()
        .flatMap((entry) => {
          const value = entry.fields[metric.key];
          return typeof value === "number" ? [{ date: stampLabel(entry.measuredAt), value }] : [];
        })
    : [];
  if (editor)
    return (
      <ReportEditor
        entry={editor === "new" ? null : editor}
        options={options}
        close={() => showEditor(null)}
        saved={(value) => {
          const rest = reports.filter((r) => r.id !== (value?.id || report?.id));
          setReports(
            value ? [value, ...rest].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt)) : rest,
          );
          setSelected(value?.id ?? "");
          showEditor(null);
        }}
      />
    );
  const add = (
    <Button icon={<Plus size={17} />} onClick={() => showEditor("new")}>
      Add report
    </Button>
  );
  if (!report)
    return (
      <div className="nutrition-layout first-report">
        <section>
          <ScanLine size={46} />
          <h2 className="feature-title">Body composition</h2>
          <p>Scan a measurement report or enter the numbers manually. Review your readings before saving.</p>
          {add}
        </section>
        <div className="report-intro">
          <h3>Track changes</h3>
          <p>Compare weight, muscle, fat and other readings across measurement dates.</p>
          <h3>Compare body regions</h3>
          <p>Check left and right arm and leg measurements alongside the trunk.</p>
          <h3>Keep the full report</h3>
          <p>Review reference ranges, device details, weight control targets and any extra notes.</p>
        </div>
      </div>
    );
  const goal = fields.recommendedCalories;
  return (
    <>
      <div className="nut-row report-picker">
        <label className="nut-label">
          Measurement
          <select value={report.id} onChange={(e) => setSelected(e.target.value)}>
            {reports.map((r) => (
              <option key={r.id} value={r.id}>
                {stampLabel(r.measuredAt)}
              </option>
            ))}
          </select>
        </label>
        {add}
      </div>
      <div className="nutrition-layout">
        <section>
          <div className="nut-row">
            <h2 className="subhead">Body composition</h2>
            <button className="nut-action" onClick={() => showEditor(report)}>
              <PenLine size={16} /> Edit
            </button>
          </div>
          <p className="nut-copy">
            {previous
              ? "Changes since " + stampLabel(previous.measuredAt)
              : "Add another report to see changes over time."}
          </p>
          <div className="composition">
            {[
              ...referenceMetrics,
              ...numericMetrics.filter((m) =>
                ["fatFreeMass", "bodyWater", "healthScore", "visceralFat", "bmr"].includes(m.key),
              ),
            ]
              .filter((m) => fields[m.key] != null)
              .map((m) => {
                const value = Number(fields[m.key]),
                  prior = previous?.fields[m.key];
                const low = fields[m.key + "Min"],
                  high = fields[m.key + "Max"];
                return (
                  <button
                    key={m.key}
                    className="metric-row"
                    aria-pressed={metric?.key === m.key}
                    onClick={() => {
                      setKey(m.key);
                      if (window.matchMedia("(max-width: 800px)").matches)
                        document.getElementById("metric-trend")?.scrollIntoView({ block: "start" });
                    }}
                  >
                    <span>
                      {m.label}
                      {typeof low === "number" && typeof high === "number" && (
                        <small>
                          Report range {num(low)}–{num(high)} ·{" "}
                          {value < low ? "Below" : value > high ? "Above" : "Within"}
                        </small>
                      )}
                    </span>
                    <strong>
                      {num(value)} <small>{m.unit}</small>
                    </strong>
                    {previous && <span>{typeof prior === "number" ? delta(value - prior) : "—"}</span>}
                  </button>
                );
              })}
          </div>
          {typeof goal === "number" && goal > 0 && (
            <div className="report-goal">
              <span>Report recommendation</span>
              <h3>{num(goal)} kcal/day</h3>
              <button
                className="nut-action"
                onClick={() => {
                  reviewGoal(Math.round(goal));
                  window.scrollTo(0, 0);
                }}
              >
                Review as calorie target →
              </button>
            </div>
          )}
        </section>
        <section id="metric-trend" style={{ scrollMarginTop: 85 }}>
          {metric && (
            <>
              <label className="nut-label">
                Metric history
                <select value={metric.key} onChange={(e) => setKey(e.target.value)}>
                  {available.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                      {m.unit ? " · " + m.unit : ""}
                    </option>
                  ))}
                </select>
              </label>
              <div className="trend-value">
                {num(Number(fields[metric.key]))} <span>{metric.unit}</span>
              </div>
              {series.length > 1 ? (
                <div style={{ height: 180 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={series} margin={chartMargin}>
                      <CartesianGrid {...gridProps} />
                      <XAxis
                        dataKey="date"
                        {...xAxisProps}
                        tickFormatter={(s) => String(s).split(" · ")[0]}
                        minTickGap={40}
                      />
                      <YAxis {...yAxisProps} domain={["auto", "auto"]} />
                      <Tooltip {...tooltipProps} />
                      <Line
                        dataKey="value"
                        name={metric.label}
                        stroke="var(--accent)"
                        strokeWidth={3}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="nut-copy">One reading for this metric so far.</p>
              )}
            </>
          )}
          <h2 className="subhead mt-8">Body regions</h2>
          <table className="regions">
            <thead>
              <tr>
                <th>Region</th>
                <th>Fat</th>
                <th>Muscle</th>
              </tr>
            </thead>
            <tbody>
              {regions.map(([k, label]) => (
                <tr key={k}>
                  <th>{label}</th>
                  {["Fat", "Muscle"].map((suffix) => {
                    const mass = fields[k + suffix],
                      pct = fields[k + suffix + "Pct"];
                    return (
                      <td key={suffix}>
                        {mass != null ? mass + " kg" : "—"}
                        {pct != null && <small>{pct}%</small>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="nut-copy">Percentages use the reference values printed on the report.</p>
          {["Arm", "Leg"].flatMap((part) =>
            ["Muscle", "Fat"].map((suffix) => {
              const left = fields["left" + part + suffix],
                right = fields["right" + part + suffix];
              return typeof left === "number" && typeof right === "number" ? (
                <p className="side-diff" key={part + suffix}>
                  {part} {suffix.toLowerCase()}{" "}
                  <strong>
                    {left === right
                      ? "Equal"
                      : num(Math.abs(left - right)) + " kg more on the " + (left > right ? "left" : "right")}
                  </strong>
                </p>
              ) : null;
            }),
          )}
        </section>
      </div>
      <section className="full-report">
        <div className="nut-row">
          <h2 className="subhead">Full report</h2>
          <a
            className="nut-action"
            download={"InBody-" + report.measuredAt.slice(0, 10) + ".json"}
            href={
              "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(fields, null, 2))
            }
          >
            <Download size={16} /> Export JSON
          </a>
        </div>
        <p className="nut-copy">
          For personal tracking. The report’s reference ranges and categories are reproduced as printed.
        </p>
        {groups.map((group) => (
          <details key={group.title}>
            <summary>
              {group.title} <small>{group.fields.filter((m) => fields[m.key] != null).length} readings</small>
            </summary>
            <dl>
              {group.fields.map((m) => (
                <div key={m.key}>
                  <dt>{m.label}</dt>
                  <dd dir="auto">
                    {fields[m.key] != null ? String(fields[m.key]) + (m.unit ? " " + m.unit : "") : "—"}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </section>
    </>
  );
}

function ReportEditor({
  entry,
  options,
  close,
  saved,
}: {
  entry: BodyEntry | null;
  options: GeminiOptions;
  close: () => void;
  saved: (entry: BodyEntry | null) => void;
}) {
  const [fields, setFields] = useState<ReportFields>(entry?.fields ?? {});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [changed, setChanged] = useState(false);
  function fill(result: ReportFields) {
    setFields(result);
    setChanged(true);
    setError("");
  }
  function change(key: string, value: string) {
    setFields({ ...fields, [key]: value });
    setChanged(true);
  }
  async function submit(remove = false) {
    if (busy || scanning) return;
    if (remove && !window.confirm("Delete this report and its measurements?")) return;
    setBusy(true);
    setError("");
    try {
      if (remove && entry) {
        const result = await removeReport(entry.id);
        if (result.ok) saved(null);
        else setError(result.error);
      } else {
        const result = await saveReport(fields, entry?.id);
        if (result.ok) saved(result.data);
        else setError(result.error);
      }
    } catch {
      setError("Couldn’t save changes. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="nut-action nut-back"
        disabled={busy}
        onClick={() => {
          if (!changed || window.confirm("Discard these report changes?")) close();
        }}
      >
        <ArrowLeft size={17} /> InBody
      </button>
      <div className="nutrition-layout report-edit">
        <section>
          <h2 className="subhead">{entry ? "Edit report" : "New report"}</h2>
          <ScanPhoto options={options} kind="report" onReport={fill} onBusy={setScanning} />
          <p className="nut-copy">
            A scan replaces the fields in this draft. Blank values stay unknown. Check the date, units and
            each side of the body against the original.
          </p>
          {fields.uncertain && <p className="nut-status">Check these readings · {fields.uncertain}</p>}
        </section>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <h3>Review measurements</h3>
          <p className="nut-copy">
            {metrics.filter((m) => fields[m.key] != null && fields[m.key] !== "").length} fields filled. Enter
            the local measurement time and at least one reading.
          </p>
          {groups.map((group, i) => (
            <details key={group.title} open={i < 2}>
              <summary>
                {group.title}{" "}
                <small>
                  {group.fields.filter((m) => fields[m.key] != null && fields[m.key] !== "").length} /{" "}
                  {group.fields.length}
                </small>
              </summary>
              <div className="nut-fields">
                {group.fields.map((m) =>
                  m.long ? (
                    <label className="nut-label full" key={m.key}>
                      {m.label}
                      <textarea
                        rows={3}
                        value={fields[m.key] ?? ""}
                        onChange={(e) => change(m.key, e.target.value)}
                      />
                    </label>
                  ) : (
                    <Field
                      key={m.key}
                      label={
                        m.key === "measuredAt"
                          ? "Measurement date and time"
                          : m.label + (m.unit ? " (" + m.unit + ")" : "")
                      }
                      dir="auto"
                      wrapperClassName={m.key === "measuredAt" ? "full" : ""}
                      value={fields[m.key] ?? ""}
                      type={m.key === "measuredAt" ? "datetime-local" : m.text ? "text" : "number"}
                      step={m.key === "measuredAt" ? 1 : m.text ? undefined : "any"}
                      onChange={(e) => change(m.key, e.target.value)}
                    />
                  ),
                )}
              </div>
            </details>
          ))}
          {error && <p role="alert">{error}</p>}
          <div className="nut-row pt-5">
            <Button type="submit" disabled={scanning} loading={busy}>
              Save report
            </Button>
            {entry && (
              <button
                className="nut-danger"
                type="button"
                disabled={busy || scanning}
                onClick={() => void submit(true)}
              >
                Delete report
              </button>
            )}
          </div>
        </form>
      </div>
    </>
  );
}
