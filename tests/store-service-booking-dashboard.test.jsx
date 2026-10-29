import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { responses } = vi.hoisted(() => ({
  responses: {
    "/api/store/active": {
      data: {
        activeStore: { id: "store-1", name: "Studio", storeType: "GENERAL" },
        stores: [{ id: "store-1", name: "Studio", storeType: "GENERAL" }],
      },
    },
    "/api/store/products": { data: { products: [] }, isValidating: false },
    "/api/store/orders": { data: { orders: [] }, isValidating: false },
    "/api/store": { data: { store: { storeType: "GENERAL" } } },
    "/api/store/profile": { data: { store: { id: "store-1", name: "Studio" } } },
    "/api/services/bookings": {
      data: {
        bookings: [{
          id: "booking-1",
          viewerRole: "SELLER",
          status: "INQUIRY",
          product: { id: "product-1", name: "Live performance booking" },
          requirements: "Acoustic set for a wedding",
          createdAt: "2026-09-28T10:00:00.000Z",
        }],
      },
      isLoading: false,
    },
  },
}));

vi.mock("swr", () => ({ default: (key) => responses[key] || Object.entries(responses).find(([base]) => typeof key === "string" && key.startsWith(`${base}?`))?.[1] || { data: null } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/components/RentalFlowDashboard", () => ({ default: () => null }));
vi.mock("@/components/VendorOrdersBoard", () => ({ default: () => null }));

import VendorDashboard from "@/app/store/page.jsx";

describe("vendor service booking dashboard", () => {
  it("shows the product and requirements for a pending quote request", () => {
    render(<VendorDashboard />);

    const productLink = screen.getByRole("link", { name: "Live performance booking" });
    expect(productLink.getAttribute("href")).toBe("/product/product-1");
    expect(screen.getByText("Acoustic set for a wedding")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Service quote requests" })).toBeTruthy();
  });
});
