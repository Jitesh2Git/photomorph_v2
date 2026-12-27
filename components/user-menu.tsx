import Link from "next/link";
import { Button } from "@/components/ui/button";
import UserMenuDropdown from "@/components/user-menu-dropdown";
import { avatarUrl } from "@/lib/avatars";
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

  // Only what the menu shows goes to the browser.
  return <UserMenuDropdown name={user.name} email={user.email} avatarUrl={avatarUrl(user)} />;
};

export default UserMenu;
