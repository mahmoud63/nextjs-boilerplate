import { redirect } from "next/navigation";
import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { displayName } from "@/lib/coaching/access";
import { loadLibrary } from "@/lib/nutrition/libraryStore";
import { Refresh } from "../Controls";
import MealDesk from "./MealDesk";

export default async function CoachMealsPage() {
  const user = await getCurrentUser();
  if (!user?.isActive) redirect("/login");
  const [connections, templates] = await Promise.all([
    prisma.coachingLink.findMany({
      where: { coachId: user.id },
      select: { link: true, trainee: { select: { name: true, id: true, isActive: true } } },
    }),
    loadLibrary(prisma, user.id),
  ]);
  const people = connections
    .filter((row) => row.trainee?.isActive && row.trainee.id !== user.id)
    .map((row) => ({ link: row.link, name: displayName(row.trainee) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const names = people.map((p) => p.name);
  for (const p of people)
    if (names.indexOf(p.name) !== names.lastIndexOf(p.name)) p.name += " · " + p.link.slice(-5).toUpperCase();
  return (
    <>
      <Refresh />
      <MealDesk people={people} templates={templates} />
    </>
  );
}
