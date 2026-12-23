import prisma from "@/lib/db";

export const dynamic = "force-dynamic";

const respond = (body: Record<string, string>, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  if (!new URL(request.url).searchParams.has("db")) {
    return respond({ status: "ok" });
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    return respond({ status: "ok", database: "ok" });
  } catch (error) {
    console.error("[health] database check failed:", error);
    return respond({ status: "error", database: "unreachable" }, 503);
  }
}
