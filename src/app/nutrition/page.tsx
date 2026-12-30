import { redirect } from "next/navigation";
import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { getOptions } from "@/lib/nutrition/credentials";
import type { BodyEntry } from "@/lib/nutrition/fields";
import NutritionView from "./NutritionView";

export default async function NutritionPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await getCurrentUser();
  if (!user?.isActive) redirect("/login");
  const [options, reports, params] = await Promise.all([
    getOptions(user.id),
    prisma.bodyReport.findMany({
      where: { userId: user.id },
      orderBy: { measuredAt: "desc" },
      select: { id: true, measuredAt: true, fields: true },
    }),
    searchParams,
  ]);
  return (
    <NutritionView
      options={options}
      initialReports={reports as BodyEntry[]}
      startBody={params.view === "body"}
    />
  );
}
