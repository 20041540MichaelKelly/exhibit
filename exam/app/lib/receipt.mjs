import { price } from './price.mjs';

const euro = (cents) => `€${(cents / 100).toFixed(2)}`;
export function receipt(b, bike) {
  return [`Slipway Bikes, booking ${b.id}`, `${bike.name}, ${b.from} to ${b.to}`, `Total ${euro(price(b.days, bike.rate, b.member))}`].join('\n');
}
