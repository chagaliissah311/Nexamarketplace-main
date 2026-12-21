import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureAmbassadorReferral, getStoredAmbassadorReferral } from "@/lib/ambassadorReferralClient";

const storage = new Map();

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe("ambassador referral client capture", () => {
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key) => storage.get(key) || null,
        setItem: (key, value) => storage.set(key, String(value)),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("serializes captures so a later valid click replaces an earlier token", async () => {
    const firstResponse = deferred();
    const fetchMock = vi.fn()
      .mockReturnValueOnce(firstResponse.promise)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ valid: true, token: "second-token" }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const firstCapture = captureAmbassadorReferral("event-1", "AMB_FIRST");
    const secondCapture = captureAmbassadorReferral("event-1", "AMB_SECOND");
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    firstResponse.resolve({
      ok: true,
      json: async () => ({ valid: true, token: "first-token" }),
    });
    await Promise.all([firstCapture, secondCapture]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    await expect(secondCapture).resolves.toBe("AMB_SECOND");
    expect(getStoredAmbassadorReferral()).toBe("second-token");
  });

  it("returns no referral code when the link is not a valid ambassador assignment", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ valid: false }),
    }));

    await expect(captureAmbassadorReferral("event-1", "NOT_AN_AMBASSADOR")).resolves.toBeNull();
  });
});
