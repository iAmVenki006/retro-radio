import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

const STORE_NAME = "radiowala-visits";

function utcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

async function hashVisitor(seed: string): Promise<string> {
  const bytes = new TextEncoder().encode(seed);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
}

async function countPrefix(
  store: ReturnType<typeof getStore>,
  prefix: string
): Promise<number> {
  let total = 0;
  for await (const page of store.list({ prefix, paginate: true })) {
    total += page.blobs.length;
  }
  return total;
}

export default async (req: Request, context: Context) => {
  const store = getStore(STORE_NAME);
  const today = utcDateKey();

  if (req.method === "POST") {
    const ip = context.ip || "unknown";
    const ua = req.headers.get("user-agent") || "unknown";
    const siteId = context.site?.id || "radiowala";

    const visitorHash = await hashVisitor(`${siteId}|${ip}|${ua}`);
    const dailyHash = await hashVisitor(`${today}|${visitorHash}`);

    const [dailyResult, totalResult] = await Promise.all([
      store.set(`daily/${today}/${dailyHash}`, "1", { onlyIfNew: true }),
      store.set(`visitors/${visitorHash}`, "1", { onlyIfNew: true }),
    ]);

    return Response.json(
      {
        recorded: true,
        date: today,
        isNewToday: dailyResult.modified,
        isNewVisitor: totalResult.modified,
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const dateParam = new URL(req.url).searchParams.get("date");
  const targetDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;

  const [dailyUnique, totalUnique] = await Promise.all([
    countPrefix(store, `daily/${targetDate}/`),
    countPrefix(store, "visitors/"),
  ]);

  return Response.json(
    {
      date: targetDate,
      dailyUnique,
      totalUnique,
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
};

export const config: Config = {
  path: "/api/visit",
  method: ["GET", "POST"],
};
