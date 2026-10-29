import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StoreSwitcher from "@/components/vendor/StoreSwitcher";

afterEach(cleanup);

describe("StoreSwitcher", () => {
  it("keeps the selector hidden for vendors with one store", () => {
    render(<StoreSwitcher stores={[{ id: "general-1", name: "General Store", storeType: "GENERAL" }]} />);

    expect(screen.queryByRole("combobox", { name: "Current store" })).toBeNull();
  });

  it("offers only authorized stores and switches to the selected workspace", () => {
    const onSelect = vi.fn();
    render(<StoreSwitcher
      stores={[
        { id: "general-1", name: "General Store", storeType: "GENERAL" },
        { id: "landlord-1", name: "Landlord Store", storeType: "RENTALS" },
      ]}
      activeStoreId="general-1"
      onSelect={onSelect}
    />);

    const selector = screen.getByRole("combobox", { name: "Current store" });
    expect(selector.options).toHaveLength(2);
    expect(screen.getByRole("option", { name: "Landlord Store - Landlord store" })).toBeTruthy();
    fireEvent.change(selector, { target: { value: "landlord-1" } });
    expect(onSelect).toHaveBeenCalledWith("landlord-1");
  });
});
