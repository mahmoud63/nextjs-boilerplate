"use client";

import { useEffect, useState } from "react";
import { getExerciseHistory } from "@/app/actions";
import { normalizeType, type SetLog } from "@/lib/exerciseTypes";
import { PendingBars } from "@/components/ui";
import HistoryChart from "../exercise/[id]/HistoryChart";

type Log = { id: string; date: Date; sets: SetLog[] };

export default function ExerciseChart({ exerciseName, type }: { exerciseName: string; type?: string }) {
  const [history, setHistory] = useState<Log[] | null>(null);
  useEffect(() => {
    let active = true;
    getExerciseHistory(exerciseName).then(result => {
      if (active) setHistory(result.data ?? []);
    });
    return () => { active = false; };
  }, [exerciseName]);

  if (!history) return <div className="grid h-56 place-items-center"><PendingBars /></div>;
  return <HistoryChart history={history} type={normalizeType(type)} />;
}
