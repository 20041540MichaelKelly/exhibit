// The seventh day is free, and members get 10% off.
export function price(days, rate, member = false) {
  const paid = days >= 7 ? days - 1 : days;
  return Math.round(paid * rate * (member ? 0.9 : 1));
}
