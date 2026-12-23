// "2027-06-01" to "2027-06-03" is two days of hire.
const parse = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s ?? '') ? new Date(`${s}T00:00:00Z`) : new Date(NaN));
export function hireDays(from, to) {
  return Math.round((parse(to) - parse(from)) / 86_400_000);
}
