import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/app/actions";
import prisma from "@/lib/db";
import { CoachingError, displayName, requireTrainee } from "@/lib/coaching/access";
import { daySchema } from "@/lib/nutrition/validate";
import { localDay, dayLabel } from "@/lib/nutrition/fields";
import { Disconnect, MealsLink, Refresh, RefreshButton } from "../Controls";
import { Training, Report, Meals, InBody } from "./Panels";
import s from "../coaching.module.css";

type Props = {
  params: Promise<{ link: string }>;
  searchParams: Promise<{ tab?: string; day?: string; page?: string }>;
};
export default async function TraineePage({ params, searchParams }: Props) {
  const [user, { link }, query] = await Promise.all([getCurrentUser(), params, searchParams]);
  if (!user?.isActive) redirect("/login");
  const row = await requireTrainee(prisma, user.id, link).catch((e) => {
    if (e instanceof CoachingError) return null;
    throw e;
  });
  if (!row)
    return (
      <div className={s.stack}>
        <h1>Connection unavailable</h1>
        <p>This trainee is no longer available to this account.</p>
        <Link className={s.small} href="/coaching">
          Back to coaching
        </Link>
      </div>
    );
  const name = displayName(row.trainee);
  const userId = row.trainee.id;
  const date = daySchema.safeParse(query.day);
  const page = typeof query.page === "string" && /^\d{1,5}$/.test(query.page) ? Number(query.page) : 0;
  const tab = ["meals", "inbody", "report"].find((t) => t === query.tab) ?? "training";
  const connection = { link, revision: row.revision };
  return (
    <>
      <Refresh />
      <div className={s.spread}>
        <Link href="/coaching" className={s.small}>
          <ArrowLeft size={17} /> All trainees
        </Link>
        <Link className="nut-action" prefetch={false} href={"/coaching/meals?link="+link}>Meal plan</Link>
        <RefreshButton />
      </div>
      <header className={s.profile}>
        <span className="section-label">Trainee</span>
        <h1 dir="auto">{name}</h1>
        <p>
          Connected {dayLabel(row.joinedAt.toISOString(), { month: "long", day: "numeric", year: "numeric" })}
        </p>
      </header>
      <nav className={s.tabs} aria-label="Trainee data">
        <Link
          href="?tab=training"
          prefetch={false}
          scroll={false}
          aria-current={tab === "training" ? "page" : undefined}
        >
          Workouts
        </Link>
        <Link
          href="?tab=report"
          prefetch={false}
          scroll={false}
          aria-current={tab === "report" ? "page" : undefined}
        >
          Report
        </Link>
        <MealsLink selected={tab === "meals"} />
        <Link
          href="?tab=inbody"
          prefetch={false}
          scroll={false}
          aria-current={tab === "inbody" ? "page" : undefined}
        >
          InBody
        </Link>
      </nav>
      {tab === "training" ? (
        <Training coachId={user.id} userId={userId} name={name} connection={connection} page={page} />
      ) : tab === "report" ? (
        <Report userId={userId} />
      ) : tab === "meals" ? (
        <Meals
          userId={userId}
          name={name}
          connection={connection}
          day={date.success ? date.data : localDay()}
        />
      ) : (
        <InBody userId={userId} page={page} />
      )}
      <footer className={s.footer}>
        <Disconnect link={link} name={name} asCoach />
      </footer>
    </>
  );
}
