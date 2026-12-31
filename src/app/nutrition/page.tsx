import { daySchema } from "@/lib/nutrition/validate";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { getOptions } from "@/lib/nutrition/credentials";
import type { BodyEntry } from "@/lib/nutrition/fields";
import NutritionView from "./NutritionView";

export default async function NutritionPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; link?: string; day?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user?.isActive) redirect("/login");
  const params = await searchParams;
  const day = daySchema.safeParse(params.day).data ?? "";
  if (params.view === "plan" && params.link !== undefined) {
    const query = new URLSearchParams({ link: typeof params.link === "string" ? params.link : "", day });
    redirect("/coaching/meals?" + query);
  }
  const [options, reports, coaching] = await Promise.all([
    getOptions(user.id),
    prisma.bodyReport.findMany({
      where: { userId: user.id },
      orderBy: { measuredAt: "desc" },
      select: { id: true, measuredAt: true, fields: true },
    }),
    prisma.coachingLink.findFirst({ where: { coachId: user.id }, select: { link: true } }),
  ]);
  return (
    <NutritionView
      options={options}
      initialReports={reports as BodyEntry[]}
      startTab={params.view === "body" ? "body" : params.view === "plan" ? "plan" : "calories"}
      initialDay={day}
      coaching={!!coaching}
    />
  );
}
