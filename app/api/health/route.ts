import { getDb } from "@/lib/db";

// GET /api/health: is the app up, and can it reach MongoDB?
export const GET = async () => {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return Response.json({ ok: true, database: "up" });
  } catch {
    return Response.json({ ok: false, database: "down" }, { status: 503 });
  }
};
