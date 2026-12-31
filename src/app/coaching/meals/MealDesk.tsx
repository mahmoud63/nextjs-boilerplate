"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowUpRight, BookOpen, CalendarDays, UsersRound, Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { localDay } from "@/lib/nutrition/fields";
import { daySchema } from "@/lib/nutrition/validate";
import type { PlannerPerson } from "@/lib/nutrition/plans";
import type { MealTemplate } from "@/lib/nutrition/library";
import WeekPlanner from "@/app/nutrition/WeekPlanner";
import Library from "./Library";
import s from "./meals.module.css";

export default function MealDesk({
  people,
  templates,
}: {
  people: PlannerPerson[];
  templates: MealTemplate[];
}) {
  const query = useSearchParams();
  const library = query.get("view") === "library";
  const link = query.get("link") ?? "";
  const person = people.find((p) => p.link === link);
  const date = daySchema.safeParse(query.get("day")).data ?? "";
  const [notice, setNotice] = useState("");
  function open(showLibrary: boolean, who = link, day = date, replace = false) {
    const params = new URLSearchParams();
    if (showLibrary) params.set("view", "library");
    if (who) params.set("link", who);
    if (day) params.set("day", day);
    const url = "/coaching/meals" + (params.size ? "?" + params : "");
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    if (!replace) window.scrollTo(0, 0);
    setNotice("");
  }
  return (
    <div className={"nutrition " + s.desk}>
      <Link href="/coaching" className="nut-action">
        <ArrowLeft size={16} /> Coaching
      </Link>
      <div className={s.mast}>
        <h1>{library ? "Meal library" : "Meal plans"}</h1>
        {!library && person ? (
          <Button
            variant="secondary"
            size="sm"
            icon={<UsersRound size={16} />}
            onClick={() => open(false, "")}
          >
            All trainees
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            icon={library ? <CalendarDays size={17} /> : <BookOpen size={17} />}
            onClick={() => open(!library)}
          >
            {library ? "Trainee plans" : "Meal library"}
          </Button>
        )}
      </div>
      {library ? (
        <Library
          templates={templates}
          people={people}
          person={person}
          day={date}
          assigned={(recipient, day, message) => {
            open(false, recipient.link, day);
            setNotice(message + " for " + recipient.name + ".");
          }}
        />
      ) : person ? (
        <div>
          {notice && (
            <p className="nut-status" role="status">
              {notice}
            </p>
          )}
          <WeekPlanner
            key={person.link}
            person={person}
            controls={(add, busy) => (
              <div className={s.destination}>
                <label>
                  Planning for
                  <select
                    aria-label="Plan for"
                    value={person.link}
                    disabled={busy}
                    onChange={(e) => open(false, e.target.value)}
                  >
                    {people.map((p) => (
                      <option key={p.link} value={p.link}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={s.buttons}>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Plus size={16} />}
                    disabled={busy}
                    onClick={add}
                  >
                    Custom meal
                  </Button>
                  <Button
                    size="sm"
                    icon={<BookOpen size={16} />}
                    disabled={busy}
                    onClick={() => open(true, link, date || localDay())}
                  >
                    From library
                  </Button>
                </div>
              </div>
            )}
            initialDay={date}
            choose={(day) => open(false, link, day, true)}
          />
        </div>
      ) : (
        <>
          {link && <p role="alert">This trainee connection is unavailable. Select an active trainee.</p>}
          <h2>Choose a trainee</h2>
          <p className="nut-copy">
            Each trainee has a separate schedule. Start with a custom meal or copy a meal or week from your
            library.
          </p>
          {people.length === 0 && (
            <p>
              Connect a trainee using your{" "}
              <Link href="/coaching" className="nut-action">
                coach code
              </Link>{" "}
              to start planning.
            </p>
          )}
          {people.map((p) => (
            <button key={p.link} className={s.person} onClick={() => open(false, p.link, date || localDay())}>
              <span>{p.name.slice(0, 1).toUpperCase()}</span>
              <strong>{p.name}</strong>
              <span>
                Plan meals <ArrowUpRight size={16} />
              </span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}
