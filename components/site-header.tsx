import Link from "next/link";
import { Suspense } from "react";
import ModeToggle from "@/components/mode-toggle";
import UserMenu from "@/components/user-menu";

const SiteHeader = () => {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="font-heading text-lg font-semibold">
          PhotoMorph
        </Link>
        <div className="flex items-center gap-1">
          <ModeToggle />
          {/* Same size as the avatar, so nothing shifts when the session arrives. */}
          <Suspense fallback={<div className="size-8" />}>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
};

export default SiteHeader;
