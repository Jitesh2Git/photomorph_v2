import { headers } from "next/headers";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import UserMenuDropdown from "@/components/user-menu-dropdown";
import { getAuth } from "@/lib/auth";

// Reads the session on the server for every request, so it sits inside
// <Suspense> in the header (Cache Components: the rest of the page stays static).
const UserMenu = async () => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return (
      <Button asChild variant="ghost" size="sm">
        <Link href="/sign-in">Sign in</Link>
      </Button>
    );
  }

  // Only what the menu shows goes to the browser.
  return <UserMenuDropdown name={session.user.name} email={session.user.email} />;
};

export default UserMenu;
