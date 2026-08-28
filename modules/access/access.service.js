import { findUserAccess } from "./access.repository.js";

export async function getUserAccessLibrary(userId) {
  const [grants, tickets, subscriptions] = await findUserAccess(userId);
  return { grants, tickets, subscriptions };
}
