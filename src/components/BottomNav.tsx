"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Dumbbell, Utensils, Layers3, Compass, ChartNoAxesCombined, UsersRound, Settings2 } from "lucide-react";

const destinations = [
  { href: "/", label: "Training", icon: Dumbbell, child: "/exercise/" },
  { href: "/routines", label: "Routines", icon: Layers3, child: "/studio" },
  { href: "/nutrition", label: "Nutrition", icon: Utensils },
  { href: "/marketplace", label: "Explore", icon: Compass },
  { href: "/history", label: "History", icon: ChartNoAxesCombined, child: "/history/" },
  { href: "/coaching", label: "Coaching", icon: UsersRound, child: "/coaching/" },
  { href: "/settings", label: "Settings", icon: Settings2, child: "/admin" },
];

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-pending animate-scan" /> : null;
}

export default function WorkoutNav() {
  const path = usePathname();
  return (
    <nav className="workout-nav" aria-label="Main">
      {destinations.map(({ href, label, icon: Icon, child }) => {
        const active = path === href || (child && path.startsWith(child));
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}>
            <Icon size={19} strokeWidth={1.9} /><span>{label}</span><Pending />
          </Link>
        );
      })}
    </nav>
  );
}
