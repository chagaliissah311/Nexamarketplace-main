import { Webhook } from 'svix';
import { headers } from 'next/headers';
import { WebhookEvent } from '@clerk/nextjs/server';
import prisma from '@/lib/prisma';
import logger from '@/lib/logger';
import { validateWebhookHeaders } from '@/lib/requestValidation';

const log = logger.child({ route: '/api/webhooks/clerk' });

export const dynamic = 'force-dynamic';

export async function GET() {
  return new Response('Webhook endpoint is live', { status: 200 });
}

export async function POST(req: Request) {
  const SIGNING_SECRET = process.env.CLERK_WEBHOOK_SECRET || process.env.SIGNING_SECRET;

  if (!SIGNING_SECRET) {
    throw new Error('Missing signing secret');
  }

  const wh = new Webhook(SIGNING_SECRET as string);
  const headerPayload = await headers();
  const headerValidation = validateWebhookHeaders(headerPayload);
  if (!headerValidation.ok) {
    return new Response(headerValidation.error, { status: headerValidation.status });
  }

  const body = await req.text();
  if (body.length > 256 * 1024) {
    return new Response('Payload too large', { status: 413 });
  }

  const svixId = headerPayload.get('svix-id') || '';
  const svixTimestamp = headerPayload.get('svix-timestamp') || '';
  const svixSignature = headerPayload.get('svix-signature') || '';

  let event: WebhookEvent;
  try {
    event = wh.verify(body, {
      'svix-id': svixId,
      'svix-timestamp': svixTimestamp,
      'svix-signature': svixSignature,
    }) as WebhookEvent;
  } catch (err) {
    log.warn({ err }, 'Error verifying webhook signature');
    return new Response('Invalid signature', { status: 400 });
  }

  const data = event.data as any;
  const userId = data?.id;
  const email = data?.email_addresses?.[0]?.email_address || '';
  const name = [data?.first_name, data?.last_name].filter(Boolean).join(' ').trim() || 'User';
  const image = data?.image_url || data?.profile_image_url || '';

  log.info({ event: event.type, userId }, 'Received webhook');

  if (!userId) {
    log.warn({ data }, 'Webhook payload missing user ID');
    return new Response('Missing user ID', { status: 400 });
  }

  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  const isAdminByEmail = adminEmail ? email.toLowerCase() === adminEmail : false;
  const role = isAdminByEmail ? 'ADMIN' : 'BUYER';

  try {
    if (event.type === 'user.created') {
      await prisma.user.upsert({
        where: { id: userId },
        update: { email, name, image, role },
        create: { id: userId, email, name, image, role },
      });
    }

    if (event.type === 'user.updated') {
      await prisma.user.upsert({
        where: { id: userId },
        update: { email, name, image, role },
        create: { id: userId, email, name, image, role },
      });
    }

    if (event.type === 'user.deleted') {
      await prisma.user.deleteMany({
        where: { id: userId },
      });
    }
  } catch (error) {
    const msg = error?.message || String(error);
    const code = error?.code || 'unknown';
    log.error({ code, message: msg, err: error }, 'Prisma webhook error');
    return new Response(JSON.stringify({ error: 'Database error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response('Webhook received', { status: 200 });
}
