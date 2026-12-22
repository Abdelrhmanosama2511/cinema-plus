import test from 'node:test';
import assert from 'node:assert';
import { start } from '../src/main';
const url = 'http://localhost:3111/api/';
async function call(path: string, body?: any, t?: string) {
  const r = await fetch(url + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t } });
  return { code: r.status, data: await r.json() as any };
}
test('booking flow', async t => {
  const stop = await start(3111);
  t.after(stop);
  const user = async (n: string) => (await call('auth', { email: `${n}${Date.now()}@t.co`, password: 'password1', register: true })).data.token;
  const a = await user('a'), b = await user('b');
  const id = (await call('showtimes')).data.at(-1).id;
  const seat = (await call(`showtimes/${id}/seats`)).data.find((s: any) => !s.taken).seat;
  const hold = { showtimeId: id, seats: [seat] };
  const pay = { showtimeId: id, tickets: [{ seat, type: 'adult' }], method: 'card' };
  assert.equal((await call('holds', hold)).code, 401);
  const race = await Promise.all([call('holds', hold, a), call('holds', hold, b)]);
  assert.deepEqual(race.map(r => r.code).sort(), [201, 409]);
  const [win, lose] = race[0].code === 201 ? [a, b] : [b, a];
  assert.equal((await call('bookings', pay, lose)).code, 409);
  assert.equal((await call('bookings', { ...pay, decline: true }, win)).code, 402);
  assert.equal((await call('bookings', { ...pay, promo: 'BAD' }, win)).code, 400);
  const done = await call('bookings', pay, win);
  assert.equal(done.data.status, 'confirmed');
  assert.equal((await call('holds', hold, lose)).code, 409);
  const [ticket] = (await call('bookings', undefined, win)).data;
  assert.equal(ticket.ref, done.data.ref);
  assert.match(ticket.qr, /^data:image\/png/);
});
