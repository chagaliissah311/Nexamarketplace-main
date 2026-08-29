import { readAdminDashboard } from "./administration.repository.js";

export async function getAdminDashboard() {
  const dashboard = await readAdminDashboard();
  return {
    ...dashboard,
    platformRevenue: Math.round(dashboard.grossRevenue * 0.1 * 100) / 100,
  };
}
