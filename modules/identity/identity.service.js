import { findUser, updateUser } from "./identity.repository.js";

export async function requireExistingUser(userId, options = {}) {
  if (!userId) throw new Error("Unauthorized");
  const user = await findUser(userId, options);
  if (!user) throw new Error("User not found");
  return user;
}

export async function getUserProfile(userId) {
  return findUser(userId, { select: { phoneNumber: true } });
}

export async function updateUserPhone(userId, phoneNumber) {
  const cleaned = String(phoneNumber || "").replace(/\s/g, "");
  if (!/^[0-9+\-]{9,15}$/.test(cleaned)) throw new Error("Valid phone number is required");
  await updateUser(userId, { phoneNumber: cleaned });
  return cleaned;
}

export { findUser };
