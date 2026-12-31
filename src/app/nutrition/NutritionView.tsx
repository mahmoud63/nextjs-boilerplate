"use client";

import Link from "next/link";
import { useState } from "react";
import { Settings2 } from "lucide-react";
import { PageTitle, Tabs } from "@/components/ui";
import { localDay, type BodyEntry, type GeminiOptions } from "@/lib/nutrition/fields";
import WeekPlanner from "./WeekPlanner";
import Calories from "./Calories";
import InBody from "./InBody";

export default function NutritionView({
  options,
  initialReports,
  startTab,
  initialDay,
  coaching,
}: {
  options: GeminiOptions;
  initialReports: BodyEntry[];
  startTab: "body" | "plan" | "calories";
  initialDay: string;
  coaching: boolean;
}) {
  const [tab, setTab] = useState(startTab);
  const [reports, setReports] = useState(initialReports);
  const [day, setDay] = useState(initialDay);

  function showPlan(date: string) {
    window.scrollTo(0, 0);
    setDay(date);
    setTab("plan");
    window.history.replaceState(null, "", "/nutrition?view=plan&day=" + date);
  }
  const [suggestion, setSuggestion] = useState<number | null>(null);
  return (
    <div className="nutrition">
      <PageTitle
        title="Nutrition"
        right={
          <Link href="/settings#gemini" className="nut-action">
            <Settings2 size={17} />
            {options.configured ? "Gemini settings" : "Set up Gemini"}
          </Link>
        }
      />
      <Tabs
        items={[
          { value: "calories", label: "Calories" },
          { value: "plan", label: "Week plan" },
          { value: "body", label: "InBody" },
        ]}
        value={tab}
        onChange={(v) => {
          window.history.replaceState(
            null,
            "",
            v === "calories"
              ? "/nutrition" + (day ? "?day=" + day : "")
              : "/nutrition?view=" + v + (v === "plan" && day ? "&day=" + day : ""),
          );
          setTab(v);
          setSuggestion(null);
        }}
      />
      {coaching && tab !== "body" && (
        <div className="nut-row coaching-entry">
          <span>{tab === "plan" ? "My personal plan" : "My diary"}</span>
          <Link href={"/coaching/meals" + (day ? "?day=" + day : "")} prefetch={false} className="nut-action">
            Plan for a trainee →
          </Link>
        </div>
      )}
      {tab === "calories" ? (
        <Calories
          key={day}
          options={options}
          selected={day}
          planDay={showPlan}
          setSelected={(date) => {
            setDay(date);
            window.history.replaceState(null, "", "/nutrition?day=" + date);
          }}
          suggested={suggestion}
          clearSuggestion={() => setSuggestion(null)}
        />
      ) : tab === "plan" ? (
        <WeekPlanner
          initialDay={day}
          choose={(date) => {
            setDay(date);
            window.history.replaceState(null, "", "/nutrition?view=plan&day=" + date);
          }}
          diary={(date) => {
            window.scrollTo(0, 0);
            setDay(date);
            setTab("calories");
            window.history.replaceState(null, "", "/nutrition?day=" + date);
          }}
        />
      ) : (
        <InBody
          reports={reports}
          setReports={setReports}
          options={options}
          reviewGoal={(value) => {
            setSuggestion(value);
            setDay(localDay());
            window.history.replaceState(null, "", "/nutrition");
            setTab("calories");
          }}
        />
      )}
    </div>
  );
}
