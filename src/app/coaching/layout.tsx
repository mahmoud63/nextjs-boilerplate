import type { ReactNode } from "react";
import type { Metadata } from "next";
import styles from "./coaching.module.css";

export const metadata: Metadata = {
  title: "Coaching · Beast Tracker",
  robots: { index: false, follow: false },
};

export default function CoachingLayout({ children }: { children: ReactNode }) {
  return <div className={styles.shell}>{children}</div>;
}
