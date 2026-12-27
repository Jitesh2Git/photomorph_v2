import { connection } from "next/server";
import { HARD_STOP_MESSAGES } from "@/lib/hard-stop-rules";
import { getHardStop } from "@/lib/hard-stops";

// Tells everyone when a free limit has paused the app. Reads the database on every
// request, so it sits inside <Suspense> in the layout.
const HardStopBanner = async () => {
  await connection();
  // Only a notice: if the check itself fails, the page still works. Uploads run their own.
  const stop = await getHardStop().catch(() => null);
  if (!stop || stop === "unknown") return null;

  return (
    <div role="status" className="border-b bg-muted px-4 py-2 text-center text-sm">
      {HARD_STOP_MESSAGES[stop]}
    </div>
  );
};

export default HardStopBanner;
