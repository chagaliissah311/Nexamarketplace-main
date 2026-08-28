import { findUser } from "./identity.repository.js";

export async function requireExistingUser(userId, options = {}) {
  if (!userId) throw new Error("Unauthorized");
  const user = await findUser(userId, options);
  if (!user) throw new Error("User not found");
  return user;
}

export { findUser };
