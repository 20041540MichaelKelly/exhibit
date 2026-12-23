import { hireDays } from './dates.mjs';
import { price } from './price.mjs';

export const bikes = [
  { id: 1, name: 'Town bike', rate: 1500, owned: 4 },
  { id: 2, name: 'Electric bike', rate: 3200, owned: 2 },
  { id: 3, name: 'Cargo bike', rate: 4000, owned: 1 },
];
export const bookings = [];
export const left = (bike) => bike.owned - bookings.filter((b) => b.bike === bike.id && !b.cancelled).length;
const cardCheck = () => new Promise((r) => setTimeout(r, 5 + Math.random() * 25));
const holds = new Map();

export async function book({ bike: id, name, from, to, member }) {
  const bike = bikes.find((b) => b.id === Number(id)), days = hireDays(from, to);
  if (!bike) return [404, { error: 'We do not have that bike.' }];
  if (!String(name ?? '').trim()) return [422, { error: 'Tell us your name.' }];
  if (!(days >= 1)) return [422, { error: 'The return date must be after the first day.' }];
  if (left(bike) - (holds.get(bike.id) ?? 0) < 1) return [409, { error: 'That bike has just gone.' }];
  holds.set(bike.id, (holds.get(bike.id) ?? 0) + 1);
  try { await cardCheck(); } finally { holds.set(bike.id, holds.get(bike.id) - 1); }
  const isMember = member === true || member === 'on';
  bookings.push({ id: bookings.length + 1, bike: bike.id, name: String(name).trim(), from, to, days, member: isMember, cents: price(days, bike.rate, isMember), cancelled: false });
  return [201, bookings.at(-1)];
}

export function cancel(id) {
  const b = bookings.find((x) => x.id === Number(id));
  if (!b) return [404, { error: 'No such booking.' }];
  b.cancelled = true;
  return [200, b];
}
