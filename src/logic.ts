import { createHmac, scryptSync, randomBytes, timingSafeEqual } from 'crypto';
export const PRICES: Record<string, number> = { adult: 120, child: 80, student: 90 };
export const PROMOS: Record<string, number> = { SAVE10: 10 };
export const SEATS = [...'ABCDE'].flatMap(r => Array.from({ length: 9 }, (_, i) => r + (i + 1)));
export function quote(types: string[], promo?: string) {
  const subtotal = types.reduce((s, t) => { if (!Object.hasOwn(PRICES, t)) throw new Error('Invalid ticket type'); return s + PRICES[t]; }, 0);
  const code = promo?.trim().toUpperCase();
  if (code && !Object.hasOwn(PROMOS, code)) throw new Error('Invalid promo code');
  const discount = code ? Math.round(subtotal * PROMOS[code] / 100) : 0;
  return { subtotal, discount, total: subtotal - discount };
}
export function payment(method: string, decline?: boolean) {
  if (!['card', 'wallet', 'cinema'].includes(method)) throw new Error('Invalid payment method');
  if (method === 'cinema') return 'reserved';
  return decline ? 'declined' : 'confirmed';
}
export const bookingRef = () => 'CB-' + randomBytes(5).toString('hex').toUpperCase();
const secret = () => process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET missing'); })();
const sign = (v: string) => createHmac('sha256', secret()).update(v).digest('hex');
export function makeToken(id: number, exp = Date.now() + 864e5) { return `${id}.${exp}.${sign(`${id}.${exp}`)}`; }
export function readToken(t = '') {
  const [id, exp, mac = ''] = t.replace('Bearer ', '').split('.');
  const good = sign(`${id}.${exp}`);
  return mac.length === good.length && timingSafeEqual(Buffer.from(mac), Buffer.from(good)) && +exp > Date.now() ? +id : null;
}
export function hash(pw: string, salt = randomBytes(16).toString('hex')) { return salt + ':' + scryptSync(pw, salt, 32).toString('hex'); }
export const check = (pw: string, h: string) => hash(pw, h.split(':')[0]) === h;
