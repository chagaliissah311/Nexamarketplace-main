import prisma from '@/lib/prisma'
import { auth } from '@clerk/nextjs/server'

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { userId } = await auth()
    if (!userId) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })

    const encoder = new TextEncoder()
    let lastSentAt = new Date(0)

    const stream = new ReadableStream({
      async start(controller) {
        // send a small comment to establish the stream
        controller.enqueue(encoder.encode(': connected\n\n'))

        // initial send: last 5 notifications
        try {
          const recent = await prisma.notification.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 5,
          })
          for (let i = recent.length - 1; i >= 0; i--) {
            const n = recent[i]
            controller.enqueue(encoder.encode(`id: ${n.id}\nevent: notification\ndata: ${JSON.stringify(n)}\n\n`))
            if (new Date(n.createdAt) > lastSentAt) lastSentAt = new Date(n.createdAt)
          }
        } catch (e) {
          // ignore initial read errors
        }

        const interval = setInterval(async () => {
          try {
            const rows = await prisma.notification.findMany({
              where: { userId, createdAt: { gt: lastSentAt } },
              orderBy: { createdAt: 'asc' },
            })
            for (const r of rows) {
              controller.enqueue(encoder.encode(`id: ${r.id}\nevent: notification\ndata: ${JSON.stringify(r)}\n\n`))
              lastSentAt = new Date(r.createdAt)
            }
            // keep-alive comment every loop
            controller.enqueue(encoder.encode(': keepalive\n\n'))
          } catch (err) {
            // swallow and continue
          }
        }, 2000)

        // stop on client disconnect
        const abort = () => {
          clearInterval(interval)
          controller.close()
        }

        request.signal.addEventListener('abort', abort)
      },
      cancel() {},
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 })
  }
}
