import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './s.css';

async function api(path: string, body?: unknown) {
  const r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sessionStorage.t || '') } });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message);
  return d;
}

function App() {
  const [page, go] = useState('home'), [all, setAll] = useState<any[]>([]), [q, setQ] = useState(''), [genre, setGenre] = useState(''), [date, setDate] = useState('');
  const [movie, setMovie] = useState(''), [show, setShow] = useState<any>(), [seats, setSeats] = useState<any[]>([]), [sel, setSel] = useState<Record<string, string>>({});
  const [method, setMethod] = useState('card'), [promo, setPromo] = useState(''), [applied, setApplied] = useState(''), [price, setPrice] = useState<any>(), [decline, setDecline] = useState(false);
  const [mine, setMine] = useState<any[]>([]), [error, setError] = useState(''), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [logged, setLogged] = useState(!!sessionStorage.t), [left, setLeft] = useState(0);
  const run = (f: () => Promise<unknown>) => { setError(''); f().catch(e => setError(e.message)); };
  const picked = Object.keys(sel);
  const loadSeats = () => api(`showtimes/${show.id}/seats`).then(setSeats);
  useEffect(() => { run(async () => setAll(await api('showtimes'))); }, []);
  useEffect(() => { if (page !== 'seats') return; run(loadSeats); const t = setInterval(() => run(loadSeats), 3000); return () => clearInterval(t); }, [page, show]);
  useEffect(() => { if (page !== 'pay') return; const t = setInterval(() => setLeft(n => Math.max(n - 1, 0)), 1000); return () => clearInterval(t); }, [page]);
  useEffect(() => { if (page === 'pay' && left === 0) { setSel({}); go('seats'); setError('Hold expired, pick your seats again'); } }, [left]);
  const quote = async (code: string) => { setPrice(await api('quote', { types: Object.values(sel), promo: code })); setApplied(code); };
  const tickets = async () => { setMine(await api('bookings')); };
  const movies = [...new Map(all.map(s => [s.movie, s])).values()].filter(m => m.movie.toLowerCase().includes(q.toLowerCase()) && m.info.startsWith(genre) && all.some(s => s.movie === m.movie && (!date || s.date === date)));
  const open = (m: string) => { setMovie(m); go('movie'); };
  const times = all.filter(s => s.movie === movie);
  const day = times.some(s => s.date === date) ? date : times[0]?.date;
  const title = show && `${show.movie} · ${show.hall} · ${show.date} ${show.time}`;
  return <>
    <header><b onClick={() => go('home')}>CINEMA+</b>{logged ? <span><b onClick={() => run(async () => { await tickets(); go('tickets'); })}>My Tickets</b> · <b onClick={() => { sessionStorage.clear(); setLogged(false); go('home'); }}>Logout</b></span> : <b onClick={() => go('login')}>Login</b>}</header>
    <main>
      {error && <p role="alert" style={{ color: '#c8102e' }}>{error}</p>}
      {page === 'home' && <>
        <input placeholder="Search movies..." value={q} onChange={e => setQ(e.target.value)} />
        <select value={genre} onChange={e => setGenre(e.target.value)}><option value="">Genre</option>{[...new Set(all.map(s => s.info.split(' ·')[0]))].map(g => <option key={g}>{g}</option>)}</select>
        <select value={date} onChange={e => setDate(e.target.value)}><option value="">Date</option>{[...new Set(all.map(s => s.date))].sort().map(d => <option key={d}>{d}</option>)}</select>
        {movies[0] && <div className="box"><h2>{movies[0].movie}</h2><button className="red" onClick={() => open(movies[0].movie)}>Book Now</button></div>}
        <h3>Now Showing</h3>
        <div className="grid">{movies.map(m => <div key={m.movie} className="box poster" onClick={() => open(m.movie)}>{m.movie}</div>)}</div>
      </>}
      {page === 'movie' && <>
        <h2>{movie}</h2><p>{times[0]?.info}</p>
        <h3>Select date &amp; time</h3>
        {[...new Set(times.map(s => s.date))].map(d => <button key={d} className={d === day ? 'red' : ''} onClick={() => setDate(d)}>{d}</button>)}
        <div>{times.filter(s => s.date === day).map(s => <button key={s.id} onClick={() => { setShow(s); setSel({}); setSeats([]); go(logged ? 'seats' : 'login'); }}>{s.time}</button>)}</div>
      </>}
      {page === 'login' && <div className="box">
        <input placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
        <input type="password" placeholder="Password (8+)" value={pw} onChange={e => setPw(e.target.value)} />
        {[false, true].map(register => <button key={String(register)} className={register ? '' : 'red'} onClick={() => run(async () => { sessionStorage.t = (await api('auth', { email, password: pw, register })).token; setLogged(true); go(show ? 'seats' : 'home'); })}>{register ? 'Register' : 'Login'}</button>)}
      </div>}
      {page === 'seats' && <>
        <h3>{title}</h3><div className="box dark" style={{ textAlign: 'center' }}>SCREEN</div>
        <div className="seats">{seats.map(({ seat, taken }) => <button key={seat} disabled={taken} className={taken ? 'dark' : sel[seat] ? 'red' : ''} onClick={() => setSel(s => { const n = { ...s }; if (n[seat]) delete n[seat]; else n[seat] = 'adult'; return n; })}>{seat}</button>)}</div>
        <p>White: free · Navy: booked or held · Red: selected</p>
        {picked.map(s => <label key={s}>{s}<select value={sel[s]} onChange={e => setSel({ ...sel, [s]: e.target.value })}><option value="adult">Adult 120</option><option value="child">Child 80</option><option value="student">Student 90</option></select></label>)}
        <div className="box">Selected: {picked.join(', ') || 'none'}
          <button className="red" disabled={!picked.length} onClick={() => run(async () => { const h = await api('holds', { showtimeId: show.id, seats: picked }); await quote(''); setLeft(h.expiresIn); go('pay'); })}>Continue</button></div>
      </>}
      {page === 'pay' && <>
        <div className="box"><b>Booking Summary</b><p>{title}<br />{picked.map(s => `${s} (${sel[s]})`).join(', ')}<br />Discount: {price?.discount} EGP<br /><b>Total: {price?.total} EGP</b><br />Seats held for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p></div>
        {[['card', 'Credit / Debit Card'], ['wallet', 'Mobile Wallet'], ['cinema', 'Pay at Cinema']].map(([v, l]) => <p key={v}><label><input type="radio" checked={method === v} onChange={() => setMethod(v)} />{l}</label></p>)}
        <label><input type="checkbox" checked={decline} onChange={e => setDecline(e.target.checked)} />Demo: decline payment</label><br />
        <input placeholder="Promo code" value={promo} onChange={e => setPromo(e.target.value)} /><button className="dark" onClick={() => run(() => quote(promo))}>Apply</button><br />
        <button className="red" onClick={() => run(async () => { await api('bookings', { showtimeId: show.id, tickets: picked.map(seat => ({ seat, type: sel[seat] })), promo: applied, method, decline }); setSel({}); await tickets(); go('tickets'); })}>Pay Now</button>
      </>}
      {page === 'tickets' && <>
        <h2>My Tickets</h2>
        {mine.map(t => <div key={t.ref} className="box"><img src={t.qr} alt={t.ref} /><p><b>{t.movie}</b><br />{t.hall} · Seats {t.seats}<br />{t.when}<br />Booking #{t.ref}<br />{t.status === 'reserved' ? 'Pay at cinema' : 'Paid'}: {t.total} EGP</p><a href={t.qr} download={t.ref + '.png'}>Download QR</a></div>)}
      </>}
    </main>
  </>;
}
createRoot(document.getElementById('root')!).render(<App />);
