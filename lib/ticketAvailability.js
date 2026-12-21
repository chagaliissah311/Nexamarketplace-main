export function ticketAvailability(tier, now = Date.now()) {
  const capacity = tier?.capacity == null ? null : Math.max(0, Number(tier.capacity));
  const sold = Math.max(0, Number(tier?.soldCount) || 0);
  const remaining = capacity == null ? null : Math.max(0, capacity - sold);
  let label = remaining == null ? "Tickets available" : `${remaining.toLocaleString()} tickets available`;
  let available = true;
  if (tier?.isActive === false) { available = false; label = "Unavailable"; }
  else if (remaining === 0) { available = false; label = "Sold out"; }
  else if (tier?.isGroupBundle && remaining != null && remaining < 5) { available = false; label = "Not enough passes for a bundle"; }
  else if (tier?.saleStartsAt && new Date(tier.saleStartsAt).getTime() > now) { available = false; label = "Coming soon"; }
  else if (tier?.saleEndsAt && new Date(tier.saleEndsAt).getTime() <= now) { available = false; label = "Sales ended"; }
  return { available, label, remaining, filled: capacity > 0 ? Math.min(100, Math.round(sold / capacity * 100)) : null };
}
