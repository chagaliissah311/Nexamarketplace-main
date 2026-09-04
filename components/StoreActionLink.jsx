"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function StoreActionLink({ className = "", arrow = false }) {
  const [hasStore, setHasStore] = useState(false);

  useEffect(() => {
    fetch("/api/store", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => setHasStore(Boolean(data?.store)))
      .catch(() => setHasStore(false));
  }, []);

  return (
    <Link href={hasStore ? "/store" : "/create-store"} className={className}>
      {hasStore ? "Access your dashboard" : "Create a store"}
      {arrow && <span aria-hidden="true">→</span>}
    </Link>
  );
}