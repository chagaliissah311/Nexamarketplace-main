// Legacy audition creation adds a placeholder tier; it is not an admission ticket.
export function isAuditionRegistration(tier) {
  return String(tier?.name || "").trim().toLowerCase() === "audition registration";
}

export function admissionTiers(event) {
  return (event?.ticketTiers || []).filter((tier) => !isAuditionRegistration(tier));
}

export function isAuditionOnly(event) {
  return Boolean(event?.audition || event?.ticketTiers?.some(isAuditionRegistration)) && admissionTiers(event).length === 0;
}
