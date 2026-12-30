import Link from "next/link";
import { getCurrentUser } from "@/app/actions";
import { ThemeToggle } from "./ThemeToggle";
import Brand from "./Brand";
import WorkoutNav from "./BottomNav";
import { Suspense } from "react";
import { UserRound } from "lucide-react";

async function Profile() {
  const user = await getCurrentUser();
  const name = user?.name || user?.email || "";
  const initials = name.split("@")[0].trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("");
  return (
    <Link href="/settings" aria-label="Profile and history" title="Profile and history" className="athlete-avatar">
      {user?.profilePicUrl && (process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL_OIDC_TOKEN) ? (
        <img src={"/api/blob?url=" + encodeURIComponent(user.profilePicUrl)} alt="" />
      ) : initials || <UserRound size={18} />}
    </Link>
  );
}

export default function Header() {
  return (
    <header className="masthead">
      <div className="frame masthead-inner">
        <Brand />
        <WorkoutNav />
        <div className="profile-actions">
          <ThemeToggle />
          <Suspense fallback={<span className="athlete-avatar" />}><Profile /></Suspense>
        </div>
      </div>
    </header>
  );
}
