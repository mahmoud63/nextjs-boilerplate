import Link from "next/link";
import { LogoLockup } from "./ui/Logo";

export default function Brand() {
  return (
    <Link href="/" aria-label="Beast Tracker home">
      <LogoLockup />
    </Link>
  );
}
