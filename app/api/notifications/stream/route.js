import { auth } from "@clerk/nextjs/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const encoder = new TextEncoder();
  let interval;
  let timeout;
  const stream = new ReadableStream({
    start(controller) {
      const send = (value) => controller.enqueue(encoder.encode(value));
      send(": connected\n\n");
      interval = setInterval(() => send(": keep-alive\n\n"), 25_000);
      timeout = setTimeout(() => controller.close(), 5 * 60_000);
    },
    cancel() {
      clearInterval(interval);
      clearTimeout(timeout);
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream",
      "X-Accel-Buffering": "no",
    },
  });
}
