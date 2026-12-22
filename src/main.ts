import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Module, Controller, Get, Post, Body, Param, Headers, ParseIntPipe, HttpException } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Pool } from 'pg';
import Redis from 'ioredis';
import * as QR from 'qrcode';
import { readFileSync } from 'fs';
import * as L from './logic';

const db = new Pool({ connectionString: process.env.DATABASE_URL });
const redis = new Redis(process.env.REDIS_URL!);
const TTL = +(process.env.HOLD_TTL || 300);
const fail = (code: number, msg: string): never => { throw new HttpException(msg, code); };
const auth = (h: string) => L.readToken(h) ?? fail(401, 'Please log in');
const key = (s: number, seat: string) => `hold:${s}:${seat}`;
const valid = <T>(f: () => T) => { try { return f(); } catch (e: any) { return fail(400, e.message); } };
const seatList = (s: any): string[] => Array.isArray(s) && s.length && s.length <= 8 && new Set(s).size === s.length && s.every(x => L.SEATS.includes(x)) ? s : fail(400, 'Choose 1-8 valid seats');
async function showtime(id: number) {
  const r = await db.query('SELECT * FROM showtimes WHERE id=$1 AND starts>now()', [id]);
  return r.rows[0] ?? fail(404, 'Showtime not available');
}

@Controller('api')
class Api {
  @Post('auth') async login(@Body() b: any) {
    if (!/^\S+@\S+\.\S+$/.test(b.email) || typeof b.password !== 'string' || b.password.length < 8) fail(400, 'Valid email and 8+ character password required');
    if (b.register) await db.query('INSERT INTO users(email,password) VALUES($1,$2)', [b.email, L.hash(b.password)]).catch(() => fail(409, 'Email already registered'));
    const u = (await db.query('SELECT * FROM users WHERE email=$1', [b.email])).rows[0];
    if (!u || !L.check(b.password, u.password)) fail(401, 'Wrong email or password');
    return { token: L.makeToken(u.id) };
  }
  @Get('showtimes') async list() {
    return (await db.query(`SELECT id,movie,info,hall,to_char(starts,'YYYY-MM-DD') date,to_char(starts,'HH24:MI') time FROM showtimes WHERE starts>now() ORDER BY movie,starts`)).rows;
  }
  @Get('showtimes/:id/seats') async seats(@Param('id', ParseIntPipe) id: number, @Headers('authorization') h: string) {
    await showtime(id);
    const me = String(L.readToken(h));
    const booked = (await db.query('SELECT seat FROM booking_seats WHERE showtime_id=$1', [id])).rows.map(r => r.seat);
    const holders = await redis.mget(L.SEATS.map(s => key(id, s)));
    return L.SEATS.map((seat, i) => ({ seat, taken: booked.includes(seat) || (!!holders[i] && holders[i] !== me) }));
  }
  @Post('holds') async hold(@Body() b: any, @Headers('authorization') h: string) {
    const me = String(auth(h)), seats = seatList(b.seats), id = (await showtime(+b.showtimeId || 0)).id;
    // All-or-nothing, atomic in Redis
    const ok = await redis.eval(`for _,k in ipairs(KEYS) do local v=redis.call('get',k) if v and v~=ARGV[1] then return 0 end end
      for _,k in ipairs(KEYS) do redis.call('set',k,ARGV[1],'NX','EX',ARGV[2]) end return 1`, seats.length, ...seats.map(s => key(id, s)), me, TTL);
    const sold = await db.query('SELECT 1 FROM booking_seats WHERE showtime_id=$1 AND seat=ANY($2)', [id, seats]);
    if (!ok || sold.rowCount) fail(409, 'Seat already taken');
    return { expiresIn: await redis.ttl(key(id, seats[0])) };
  }
  @Post('quote') price(@Body() b: any) { return valid(() => L.quote(b.types ?? [], b.promo)); }
  @Post('bookings') async book(@Body() b: any, @Headers('authorization') h: string) {
    const user = auth(h), id = (await showtime(+b.showtimeId || 0)).id;
    const seats = seatList(b.tickets?.map((t: any) => t.seat));
    const { total } = valid(() => L.quote(b.tickets.map((t: any) => t.type), b.promo));
    const keys = seats.map(s => key(id, s));
    if ((await redis.mget(keys)).some(v => v !== String(user))) fail(409, 'Hold expired, pick your seats again');
    const status = valid(() => L.payment(b.method, b.decline));
    if (status === 'declined') fail(402, 'Payment declined, try again or change method');
    const ref = L.bookingRef(), c = await db.connect();
    try {
      await c.query('BEGIN');
      await c.query('INSERT INTO bookings VALUES($1,$2,$3,$4,$5,$6)', [ref, user, id, status, total, b.method]);
      for (const t of b.tickets) await c.query('INSERT INTO booking_seats VALUES($1,$2,$3,$4)', [ref, id, t.seat, t.type]);
      await c.query('COMMIT');
    } catch (e: any) {
      await c.query('ROLLBACK');
      if (e.code === '23505') fail(409, 'Seat already taken');
      throw e;
    } finally { c.release(); }
    await redis.del(...keys);
    return { ref, status, total };
  }
  @Get('bookings') async history(@Headers('authorization') h: string) {
    const r = await db.query(`SELECT b.ref,b.status,b.total,s.movie,s.hall,to_char(s.starts,'Dy DD Mon · HH24:MI') "when",string_agg(x.seat,', ' ORDER BY x.seat) seats
      FROM bookings b JOIN showtimes s ON s.id=b.showtime_id JOIN booking_seats x ON x.ref=b.ref WHERE b.user_id=$1 GROUP BY b.ref,s.id ORDER BY s.starts DESC`, [auth(h)]);
    return Promise.all(r.rows.map(async x => ({ ...x, qr: await QR.toDataURL(x.ref) })));
  }
  @Get('health') async health() { await db.query('SELECT 1'); await redis.ping(); return { ok: true }; }
}
@Module({ controllers: [Api] }) class App {}

export async function start(port: number) {
  L.makeToken(0); // fail fast without JWT_SECRET
  await db.query(readFileSync('src/schema.sql', 'utf8'));
  const app = await NestFactory.create<NestExpressApplication>(App, { logger: ['error', 'warn'] });
  app.useStaticAssets('web/dist');
  await app.listen(port);
  return async () => { await app.close(); await db.end(); redis.disconnect(); };
}
if (require.main === module) start(+(process.env.PORT || 3000)).then(() => console.log('CINEMA+ running'));
