const STORAGE_KEY = "nexa:ambassador-referral";
let referralCaptureQueue = Promise.resolve();

export function captureAmbassadorReferral(eventSlug, referralCode) {
  const capture = referralCaptureQueue.then(async () => {
    const response = await fetch("/api/ambassadors/referral-capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventSlug, referralCode }),
    });
    if (!response.ok) return null;

    const result = await response.json();
    if (!result.valid || typeof result.token !== "string") return null;

    try {
      window.localStorage.setItem(STORAGE_KEY, result.token);
    } catch (error) {
      console.warn("Ambassador referral fallback storage is unavailable", error);
    }
    return String(referralCode).trim().toUpperCase();
  });
  referralCaptureQueue = capture.catch(() => {});
  return capture;
}

export function getStoredAmbassadorReferral() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.warn("Ambassador referral fallback storage is unavailable", error);
    return null;
  }
}
