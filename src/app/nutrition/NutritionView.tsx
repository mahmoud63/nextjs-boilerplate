"use client";

import Link from "next/link";
import { useState } from "react";
import { Settings2 } from "lucide-react";
import { PageTitle, Tabs } from "@/components/ui";
import { localDay, type BodyEntry, type GeminiOptions } from "@/lib/nutrition/fields";
import Calories from "./Calories";
import InBody from "./InBody";

export default function NutritionView({
  options,
  initialReports,
  startBody,
}: {
  options: GeminiOptions;
  initialReports: BodyEntry[];
  startBody: boolean;
}) {
  const [tab, setTab] = useState<"calories" | "body">(startBody ? "body" : "calories");
  const [reports, setReports] = useState(initialReports);
  const [day, setDay] = useState("");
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
          { value: "body", label: "InBody" },
        ]}
        value={tab}
        onChange={(v) => {
          window.history.replaceState(null, "", v === "body" ? "/nutrition?view=body" : "/nutrition");
          setTab(v);
          setSuggestion(null);
        }}
      />
      {tab === "calories" ? (
        <Calories
          key={day}
          options={options}
          selected={day}
          setSelected={setDay}
          suggested={suggestion}
          clearSuggestion={() => setSuggestion(null)}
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
