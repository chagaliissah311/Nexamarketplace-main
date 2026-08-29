import { deleteSubscriber, findSubscriber, findSubscribers, insertSubscriber, upsertSubscriber } from "./newsletters.repository.js";

export function normalizeSubscriberEmail(value) {
  const email = String(value || "").toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("INVALID_EMAIL");
  return email;
}
export const subscribeIdempotently = (email) => upsertSubscriber(normalizeSubscriberEmail(email));
export async function subscribeOnce(email) {
  const normalized = normalizeSubscriberEmail(email);
  if (await findSubscriber(normalized)) throw new Error("ALREADY_SUBSCRIBED");
  try { return await insertSubscriber(normalized); }
  catch (error) { if (error?.code === "P2002") throw new Error("ALREADY_SUBSCRIBED"); throw error; }
}
export const listSubscribers = () => findSubscribers();
export const removeSubscriber = (email) => deleteSubscriber(normalizeSubscriberEmail(email));
