import { StrictMode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useDispatch, useSelector } from "react-redux";
import StoreProvider from "../../app/StoreProvider.js";
import cartReducer, { addToCart, hydrateCart } from "../../lib/features/cart/cartSlice.js";

const { prisma } = vi.hoisted(() => ({
  prisma: { product: { findMany: vi.fn() } },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));

import { findBulkProducts } from "../../modules/catalog/catalog.repository.js";

function CartProbe() {
  const { cartItems, isHydrated } = useSelector((state) => state.cart);
  const dispatch = useDispatch();

  return (
    <div>
      <output data-testid="cart-state">{`${isHydrated}:${cartItems["item-1"] || 0}`}</output>
      <button onClick={() => dispatch(addToCart({ productId: "item-1" }))}>Add item</button>
    </div>
  );
}

describe("cart hydration", () => {
  it("restores valid quantities and recalculates the total", () => {
    const state = cartReducer(undefined, hydrateCart({ first: 2, second: "3", invalid: 0, fractional: 1.5 }));

    expect(state.cartItems).toEqual({ first: 2, second: 3 });
    expect(state.total).toBe(5);
    expect(state.isHydrated).toBe(true);
  });

  it("preserves additions made before saved state is restored", () => {
    const stateBeforeHydration = cartReducer(undefined, addToCart({ productId: "new-item" }));
    const state = cartReducer(stateBeforeHydration, hydrateCart({ "new-item": 1, "saved-item": 2 }));

    expect(state.cartItems).toEqual({ "new-item": 2, "saved-item": 2 });
    expect(state.total).toBe(4);
  });

  it("restores the cart after remount without duplicating it in Strict Mode", async () => {
    window.localStorage.clear();
    const renderCart = () => render(
      <StrictMode>
        <StoreProvider>
          <CartProbe />
        </StoreProvider>
      </StrictMode>
    );

    const firstMount = renderCart();
    await waitFor(() => expect(screen.getByTestId("cart-state").textContent).toBe("true:0"));
    fireEvent.click(screen.getByRole("button", { name: "Add item" }));
    await waitFor(() => expect(screen.getByTestId("cart-state").textContent).toBe("true:1"));
    firstMount.unmount();

    const secondMount = renderCart();
    await waitFor(() => expect(screen.getByTestId("cart-state").textContent).toBe("true:1"));
    secondMount.unmount();
  });

  it("returns unavailable products to the cart lookup", async () => {
    prisma.product.findMany.mockResolvedValue([]);

    await findBulkProducts(["unavailable-item"]);

    const { where } = prisma.product.findMany.mock.calls[0][0];
    expect(where.id).toEqual({ in: ["unavailable-item"] });
    expect(where).not.toHaveProperty("isAvailable");
  });
});