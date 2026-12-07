/** "PKR 14,999". Plain string work (no Intl), so server and browser always render the same text. */
export function formatMoney(currency: string, amount: number): string {
  const [whole, cents] = (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return `${currency} ${cents ? `${grouped}.${cents}` : grouped}`;
}
