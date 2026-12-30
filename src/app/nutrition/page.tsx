import { displayName } from "@/lib/coaching/access";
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
  const [options, reports, params, trainees] = await Promise.all([
    getOptions(user.id),
    prisma.bodyReport.findMany({
      where: { userId: user.id },
      orderBy: { measuredAt: "desc" },
      select: { id: true, measuredAt: true, fields: true },
    }),
    searchParams,
    prisma.coachingLink.findMany({
      where: { coachId: user.id, trainee: { is: { isActive: true } } },
      select: { link: true, trainee: { select: { id: true, name: true } } },
    }),
  ]);
  const names = trainees.map((row) => displayName(row.trainee));
  return (
    <NutritionView
      options={options}
      initialReports={reports as BodyEntry[]}
      startTab={params.view === "body" ? "body" : params.view === "plan" ? "plan" : "calories"}
      initialDay={daySchema.safeParse(params.day).data ?? ""}
      initialLink={typeof params.link === "string" ? params.link : ""}
      people={trainees
        .map((row, index) => ({
          link: row.link,
          name:
            names[index] +
            (names.indexOf(names[index]) !== names.lastIndexOf(names[index])
              ? " · " + row.link.slice(-5).toUpperCase()
              : ""),
        }))
        .sort((a, b) => a.name.localeCompare(b.name))}
    />
  );
}
