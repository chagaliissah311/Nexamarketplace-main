import fs from "node:fs";
import { expect, test } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
const ownerState = process.env.PLAYWRIGHT_RENTAL_OWNER_STATE;
const otherState = process.env.PLAYWRIGHT_RENTAL_OTHER_STATE;
const rentalId = process.env.PLAYWRIGHT_RENTAL_ID;
const allowDbWrites = process.env.PLAYWRIGHT_ALLOW_DB_WRITES === "1";

function hasState(path) {
  return Boolean(path && fs.existsSync(path));
}

const configuredForE2E = allowDbWrites && rentalId && hasState(ownerState) && hasState(otherState);
test.skip(!configuredForE2E, "Set the landlord/other-landlord storage states, rental ID, and PLAYWRIGHT_ALLOW_DB_WRITES=1. Use a non-production database.");

async function getRental(context) {
  const response = await context.request.get("/api/store/rentals?limit=100");
  expect(response.ok()).toBeTruthy();
  const { rentals = [] } = await response.json();
  return rentals.find((rental) => rental.id === rentalId);
}

test("landlord updates units from the rentals dashboard", async ({ browser }) => {
  const context = await browser.newContext({ baseURL, storageState: ownerState, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  let originalCount;
  let totalUnits;
  let rentalName;

  try {
    const rental = await getRental(context);
    expect(rental, "The configured listing must belong to the landlord storage state").toBeTruthy();
    expect(Number.isInteger(rental.totalUnits) && Number.isInteger(rental.availableUnits)).toBeTruthy();
    expect(rental.availableUnits).toBeLessThan(rental.totalUnits);
    originalCount = rental.availableUnits;
    totalUnits = rental.totalUnits;
    rentalName = rental.name;

    await page.goto("/store/rentals");
    const card = page.getByTestId(`rental-card-${rentalId}`);
    await expect(card.getByText(`${originalCount} of ${totalUnits} units available`)).toBeVisible();
    await card.getByRole("button", { name: `Increase available units for ${rentalName}` }).click();
    await expect(card.getByText(`${originalCount + 1} of ${totalUnits} units available`)).toBeVisible();
  } finally {
    if (Number.isInteger(originalCount)) {
      const restore = await context.request.patch("/api/store/rentals/availability", {
        headers: { origin: baseURL },
        data: { rentalId, action: "SET_AVAILABLE", value: originalCount },
      });
      expect(restore.ok(), "The test must restore the original available count").toBeTruthy();
    }
    await context.close();
  }
});

test("a different landlord cannot change another landlord's rental", async ({ browser }) => {
  const ownerContext = await browser.newContext({ baseURL, storageState: ownerState });
  const otherContext = await browser.newContext({ baseURL, storageState: otherState });

  try {
    const rental = await getRental(ownerContext);
    expect(rental, "The target listing must belong to the owner state").toBeTruthy();
    const before = rental.availableUnits;

    const response = await otherContext.request.patch("/api/store/rentals/availability", {
      headers: { origin: baseURL },
      data: { rentalId, action: "SET_AVAILABLE", value: before },
    });
    expect(response.status()).toBe(404);

    const after = await getRental(ownerContext);
    expect(after.availableUnits).toBe(before);
  } finally {
    await Promise.all([ownerContext.close(), otherContext.close()]);
  }
});
