"use client";

import { useEffect, useState } from "react";

export function usePaymentProviders() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadProviders() {
      try {
        const response = await fetch("/api/payment-providers", {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Payment methods are unavailable.");
        if (!Array.isArray(payload.providers)) throw new Error("Payment methods response was invalid.");
        setProviders(payload.providers.filter((provider) => typeof provider === "string"));
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError.message || "Payment methods are unavailable.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadProviders();
    return () => controller.abort();
  }, []);

  return { providers, loading, error };
}
