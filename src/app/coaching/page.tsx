import { BookOpen, CalendarDays } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { displayName } from "@/lib/coaching/access";
import { Invite, Join, Roster, Disconnect, Refresh } from "./Controls";
import styles from "./coaching.module.css";
import { dayLabel } from "@/lib/nutrition/fields";

const identity = { id: true, name: true, isActive: true } as const;
export default async function CoachingPage() {
  const user = await getCurrentUser();
  if (!user?.isActive) redirect("/login");
  const [invite, connection, roster] = await Promise.all([
    prisma.coachInvite.findUnique({ where: { coachId: user.id }, select: { code: true } }),
    prisma.coachingLink.findUnique({
      where: { traineeId: user.id },
      select: {
        link: true,
        coach: { select: identity },
        lastGoal: true,
        goalDay: true,
        goalOnce: true,
        lastPlan: true,
        lastPlanId: true,
      },
    }),
    prisma.coachingLink.findMany({
      where: { coachId: user.id },
      orderBy: { joinedAt: "desc" },
      select: {
        link: true,
        joinedAt: true,
        trainee: {
          select: {
            ...identity,
            routineProfiles: { where: { isActive: true }, take: 1, select: { name: true } },
            workoutSessions: {
              where: { dayName: { not: "SYSTEM_CYCLE_MARKER" } },
              orderBy: { date: "desc" },
              take: 1,
              select: { date: true, dayName: true },
            },
          },
        },
      },
    }),
  ]);
  const asTrainee = connection !== null && roster.length === 0;
  const assigned = connection?.lastPlanId
    ? await prisma.routineProfile.findFirst({
        where: { id: connection.lastPlanId, userId: user.id },
        select: { name: true, id: true, isActive: true },
      })
    : null;
  return (
    <>
      <header className={styles.cover}>
        <p className="section-label">Beast Tracker</p>
        <h1>Coaching</h1>
        <p>
          {asTrainee
            ? "Review your coach’s updates and manage sharing."
            : "Invite your trainees or connect with your own coach."}
        </p>
        {!asTrainee && (
          <a href="#my-coach" className={styles.jump}>
            {connection ? "View my coach" : "Enter a coach code"} ↓
          </a>
        )}
      </header>
      <Refresh />
      <div className={styles.mealLinks}>
        <Link href="/coaching/meals" prefetch={false}>
          <CalendarDays size={19} /> Trainee meal plans
        </Link>
        <Link href="/coaching/meals?view=library" prefetch={false}>
          <BookOpen size={19} /> Meal library
        </Link>
      </div>
      <div className={styles.columns} data-trainee={asTrainee || undefined}>
        <section>
          <Invite code={invite?.code ?? null} name={displayName(user)} />
          {(!asTrainee || invite) && (
            <Roster
              people={roster.map(({ link, trainee: t, joinedAt }) => ({
                link,
                name: displayName(t),
                active: t.isActive,
                plan: t.isActive ? t.routineProfiles[0]?.name : undefined,
                last: t.isActive ? t.workoutSessions[0]?.dayName : undefined,
                date: ((t.isActive ? t.workoutSessions[0]?.date : undefined) ?? joinedAt)
                  .toISOString()
                  .slice(0, 10),
              }))}
            />
          )}
        </section>
        <aside id="my-coach">
          <p className="section-label">As a trainee</p>
          <h2>My coach</h2>
          {connection ? (
            <div className={styles.stack}>
              <strong className="text-xl">{displayName(connection.coach)}</strong>
              <p>
                {connection.coach.isActive
                  ? "Your coach can view your training, meals and InBody results, plan meals, assign routines and change calorie targets."
                  : "Sharing is paused while this coach is inactive."}
              </p>
              {assigned ? (
                <div className={styles.update}>
                  <p>{assigned.isActive ? "Active routine" : "In your library"}</p>
                  <Link href={"/routines?profileId=" + assigned.id}>{assigned.name} ↗</Link>
                </div>
              ) : (
                connection.lastPlan && (
                  <p>
                    Last assigned routine <strong>{connection.lastPlan}</strong>
                  </p>
                )
              )}
              {connection.lastGoal && connection.goalDay && (
                <p>
                  Last coach target{" "}
                  <Link className="text-accent font-bold" href="/nutrition">
                    {connection.lastGoal} kcal
                  </Link>{" "}
                  {connection.goalOnce ? "on" : "from"}{" "}
                  {dayLabel(connection.goalDay, { month: "short", day: "numeric", year: "numeric" })}
                </p>
              )}
              <Disconnect link={connection.link} name={displayName(connection.coach)} />
            </div>
          ) : (
            <Join />
          )}
        </aside>
      </div>
    </>
  );
}
