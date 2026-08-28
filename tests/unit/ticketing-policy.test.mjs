import { describe, expect, it } from "vitest";
import { canCheckInTicket } from "../../modules/ticketing/ticketing.service.js";

describe("ticket check-in authorization", () => {
  const ticket = { event: { store: { userId: "vendor-1" }, staff: [] } };

  it("allows administrators and the event owner", () => {
    expect(canCheckInTicket({ role: "ADMIN" }, ticket, "admin-1")).toBe(true);
    expect(canCheckInTicket({ role: "VENDOR" }, ticket, "vendor-1")).toBe(true);
  });

  it("allows active event staff and rejects unrelated users", () => {
    expect(canCheckInTicket({ role: "BUYER" }, { event: { store: { userId: "vendor-1" }, staff: [{ id: "staff-1" }] } }, "staff-user")).toBe(true);
    expect(canCheckInTicket({ role: "BUYER" }, ticket, "buyer-1")).toBe(false);
  });
});
