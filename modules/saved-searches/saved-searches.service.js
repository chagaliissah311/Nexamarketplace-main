import { createSavedSearch, deleteSavedSearch, listSavedSearches } from "./saved-searches.repository.js";

export function saveSearch(userId, input) {
  if (input?.query === undefined || !input?.filters || typeof input.filters !== "object" || Array.isArray(input.filters)) {
    throw new Error("Invalid payload parameters");
  }
  return createSavedSearch({ userId, query: String(input.query).trim().slice(0, 200), filters: input.filters });
}

export { listSavedSearches };

export async function removeSavedSearch(id, userId) {
  if (!id) throw new Error("id is required");
  const result = await deleteSavedSearch(id, userId);
  return result.count > 0;
}
