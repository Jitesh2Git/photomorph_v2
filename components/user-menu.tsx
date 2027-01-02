import Link from "next/link";
import { Button } from "@/components/ui/button";
import UserMenuDropdown from "@/components/user-menu-dropdown";
import { avatarUrl } from "@/lib/avatars";
import { getCredits } from "@/lib/credits";
import { getUser } from "@/lib/session";

// Reads the session on the server for every request, so it sits inside
// <Suspense> in the header (Cache Components: the rest of the page stays static).
const UserMenu = async () => {
  const user = await getUser();

  if (!user) {
    return (
      <Button asChild variant="ghost" size="sm">
        <Link href="/sign-in">Sign in</Link>
      </Button>
    );
  }

  // The header is on every page, so a balance that can't be read is left out.
  const credits = await getCredits(user.id).catch(() => null);

  // Only what the menu shows goes to the browser.
  return (
    <UserMenuDropdown
      name={user.name}
      email={user.email}
      avatarUrl={avatarUrl(user)}
      credits={credits}
    />
  );
};

export default UserMenu;
