import type { Metadata } from "next";
import Link from "next/link";

import { ArrowUpRight, Plus } from "lucide-react";
import Brand from "@/components/Brand";
import LandingNav from "./LandingNav";
import InstallGuide from "./InstallGuide";


export const metadata: Metadata = {
  title: "Beast Tracker — Workout log and routine builder",
  description:
    "A workout tracker built around real programming: exercise types that log what they should, RPE and target weights, block periodisation, in-app demos, and routines you can share.",
};

const faqs = [
  {
    q: "Is it free?",
    a: "Yes. Create an account, build your routine, and start logging. There is no paywall on tracking.",
  },
  {
    q: "Do I need to install anything?",
    a: "No. It runs in any browser. Installing it as an app is optional — it just makes it full screen and one tap from your home screen.",
  },
  {
    q: "Does it work offline?",
    a: "The app shell is cached, so it opens without a connection. Logging sets needs a connection to save to your account.",
  },
  {
    q: "Can I bring my own programme?",
    a: "Yes. Build days and exercises yourself, or copy a published routine from the marketplace and edit every field — sets, reps, RPE, rest, notes and order.",
  },
];

export default function WelcomePage() {
  return (
    <div id="top" className="welcome">
      <LandingNav />
      <section className="campaign">
        <div className="photo" />
        <div className="frame">
          <h1 className="feature-title">Every set.<br />Every <em>rep.</em></h1>
          <p>Plan your workouts, log each set and see your progress as you train.</p>
          <Link className="campaign-link" href="/login">Start tracking <ArrowUpRight size={20} /></Link>
        </div>
      </section>
      <section id="features" className="editorial-spread frame">
        <div className="spread-photo" />
        <div>
          <h2 className="feature-title">Your training plan</h2>
          <h3>Build a routine</h3>
          <p>Arrange your training and rest days. Set reps, target weights, effort and rest times for each movement.</p>
          <h3>Keep your cues close</h3>
          <p>Add warm-ups, coaching notes and video demos to your sessions.</p>
          <h3>Share a program</h3>
          <p>Publish your routine or save a community plan and adapt it to your goals.</p>
        </div>
      </section>
      <section id="tracking" className="editorial-spread frame">
        <div>
          <h2 className="feature-title">The training log</h2>
          <h3>Log the right numbers</h3>
          <p>Enter kilos and reps for lifts, time your holds, or track distance and duration for cardio. Rest starts automatically between sets.</p>
          <h3>Follow your progress</h3>
          <p>See your last set before the next one. Compare past sessions and chart your best weight, reps or time for each exercise.</p>
        </div>
        <div className="spread-photo" />
      </section>
      <section id="install" className="editorial-spread frame">
        <h2 className="feature-title">Install the app</h2>
        <InstallGuide />
      </section>
      <section id="faq" className="editorial-spread frame">
        <h2 className="feature-title">FAQ</h2>
        <div>{faqs.map(({ q, a }) => <details key={q}>
          <summary>{q}<Plus size={20} /></summary><p>{a}</p>
        </details>)}</div>
      </section>
      <footer className="frame"><Brand /><Link href="/login">Sign in</Link></footer>
    </div>
  );
}
