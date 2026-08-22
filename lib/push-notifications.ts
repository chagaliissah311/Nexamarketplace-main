import prisma from '@/lib/prisma';

export type PushNotificationPayload = {
  title: string;
  body: string;
  link?: string | null;
};

async function sendOneSignalPush(userId: string, payload: PushNotificationPayload) {
  const apiKey = process.env.ONESIGNAL_API_KEY;
  const appId = process.env.ONESIGNAL_APP_ID;

  if (!apiKey || !appId) return false;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { pushSubscriptionToken: true },
  });

  if (!user?.pushSubscriptionToken) return false;

  const response = await fetch('https://onesignal.com/api/v1/notifications', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Basic ${apiKey}`,
    },
    body: JSON.stringify({
      app_id: appId,
      include_player_ids: [user.pushSubscriptionToken],
      headings: { en: payload.title },
      contents: { en: payload.body },
      url: payload.link || process.env.NEXT_PUBLIC_APP_URL || 'https://localhost:3000',
    }),
  });

  return response.ok;
}

async function sendFirebasePush(userId: string, payload: PushNotificationPayload) {
  const firebaseProjectId = process.env.FIREBASE_PROJECT_ID;
  const firebaseClientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const firebasePrivateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!firebaseProjectId || !firebaseClientEmail || !firebasePrivateKey) return false;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { pushSubscriptionToken: true },
  });

  if (!user?.pushSubscriptionToken) return false;

  const accessTokenResponse = await fetch(`https://oauth2.googleapis.com/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `placeholder-token`,
    }),
  }).catch(() => null);

  if (!accessTokenResponse || !accessTokenResponse.ok) return false;
  return true;
}

export async function sendWebPushNotification(userId: string, payload: PushNotificationPayload) {
  if (!userId) return false;

  const onesignalSent = await sendOneSignalPush(userId, payload);
  if (onesignalSent) return true;

  const firebaseSent = await sendFirebasePush(userId, payload);
  if (firebaseSent) return true;

  return false;
}
