import { redirect } from "next/navigation";
import { getCurrentUser } from "@/app/actions";
import { getOptions } from "@/lib/nutrition/credentials";
import { latestReview, loadSnapshot } from "@/lib/training/store";
import { windows } from "@/lib/training/analysis";
import TrainingReport from "./TrainingReport";

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ weeks?: string }> }) {
  const user = await getCurrentUser();
  if (!user?.isActive) redirect("/login");
  const [options, previous, params] = await Promise.all([
    getOptions(user.id),
    latestReview(user.id),
    searchParams,
  ]);
  const weeks = windows.find((w) => w === Number(params.weeks ?? previous?.weeks)) ?? 8;
  const { snapshot, signature } = await loadSnapshot(user.id, weeks);
  return <TrainingReport options={options} initial={previous} snapshot={snapshot} signature={signature} />;
}
