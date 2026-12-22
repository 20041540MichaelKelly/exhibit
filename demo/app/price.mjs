export const TICKET = 950;

// Groups of ten or more get 10% off.
export function total(qty) {
  const cents = qty * TICKET;
  return qty > 10 ? Math.round(cents * 0.9) : cents;
}
