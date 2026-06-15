import { Webhook } from 'svix';
import { headers } from 'next/headers';
import { WebhookEvent } from '@clerk/nextjs/server';
import prisma from '@/lib/prisma';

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
  const svix_id = headerPayload.get('svix-id');
  const svix_timestamp = headerPayload.get('svix-timestamp');
  const svix_signature = headerPayload.get('svix-signature');

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return new Response('Missing svix headers', { status: 400 });
  }

  const body = await req.text();

  let event: WebhookEvent;
  try {
    event = wh.verify(body, {
      'svix-id': svix_id,
      'svix-timestamp': svix_timestamp,
      'svix-signature': svix_signature,
    }) as WebhookEvent;
  } catch (err) {
    console.error('Error verifying webhook:', err);
    return new Response('Invalid signature', { status: 400 });
  }

  const data = event.data as any;
  const userId = data?.id;
  const email = data?.email_addresses?.[0]?.email_address || '';
  const name = [data?.first_name, data?.last_name].filter(Boolean).join(' ').trim() || 'User';
  const image = data?.image_url || data?.profile_image_url || '';

  console.log(`Received webhook event: ${event.type} for user ${userId}`);

  if (!userId) {
    console.error('Webhook payload missing user ID', data);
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
    console.error('Prisma webhook error:', code, msg);
    return new Response(JSON.stringify({ error: 'Database error', code, message: msg }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response('Webhook received', { status: 200 });
}
