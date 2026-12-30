"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import Brand from "@/components/Brand";

const links = ["Features", "Tracking", "Install", "FAQ"];

export default function LandingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="welcome-nav">
      <div className="frame">
        <Brand />
        <nav data-open={open} aria-label="Site navigation">
          {links.map(link => (
            <a key={link} href={"#" + link.toLowerCase()} onClick={() => setOpen(false)}>{link}</a>
          ))}
        </nav>
        <Link href="/login" className="sign-in-link">Sign in</Link>
        <button type="button" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
