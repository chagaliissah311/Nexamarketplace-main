const STORAGE_KEY = "nexa:contestant-referral";
let referralCaptureQueue = Promise.resolve();

export function captureContestantReferral(eventSlug, referralCode) {
  const capture = referralCaptureQueue.then(async () => {
    const response = await fetch("/api/contestants/referral-capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventSlug, referralCode }),
    });
    if (!response.ok) return false;

    const result = await response.json();
    if (!result.valid || typeof result.token !== "string") return false;

    try {
      window.localStorage.setItem(STORAGE_KEY, result.token);
    } catch (error) {
      console.warn("Contestant referral fallback storage is unavailable", error);
    }
    return true;
  });
  referralCaptureQueue = capture.catch(() => {});
  return capture;
}

export function getStoredContestantReferral() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.warn("Contestant referral fallback storage is unavailable", error);
    return null;
  }
}
