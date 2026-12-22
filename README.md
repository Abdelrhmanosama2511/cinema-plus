# CINEMA+ (Task 4, booking flow)
## Run
Needs Node 22, PostgreSQL 16, Redis 7.
    createdb cinema   # and a DB user
    cp .env.example .env   # edit values
    npm install && npm run build && npm start   # http://localhost:3000
## Test (load .env first: set -a; . ./.env; set +a)
`npm run test:unit` (6 tests) and `npm run test:int` (1 end-to-end test with failure cases). Use a separate test database; the test adds rows.
## API
POST /api/auth · GET /api/showtimes · GET /api/showtimes/:id/seats · POST /api/holds · POST /api/quote · POST /api/bookings · GET /api/bookings · GET /api/health
## Demo
1. Pick a movie and time, register. 2. Select seats and ticket types, Continue. 3. Apply SAVE10. 4. Tick "decline payment", Pay (fails); untick, Pay. 5. Show the QR ticket. For "seat taken", use a second browser.
## Publish
One Node web service (serves API and React build), managed PostgreSQL, managed Redis, HTTPS (included on hosts such as Render), optional domain, env variables, database backups. Real payments need a gateway merchant account and webhook; e-ticket email/SMS needs a provider.
## Cost per month (Render, third-party figures, check before quoting)
- Student demo: $0 on free tiers (web sleeps when idle; free Postgres expires after 30 days).
- Small always-on: web $7 + PostgreSQL $6 + Redis $10 = $23, plus storage and bandwidth overages. Source: https://expresstech.io/render-pricing/
- Not priced here: domain, email/SMS, payment gateway fees per transaction.
- Production at the Task 3 load (500 concurrent users) needs larger, redundant instances; not estimated.
## Monitoring
Implemented: /api/health (database and Redis), errors logged to the console.
Proposed: uptime check on /api/health; Prometheus + Grafana for response time, CPU, memory, PostgreSQL and Redis; Sentry for errors; alerts on payment and booking failure rates; queue failures once a worker exists.
## Not implemented
Admin dashboard, staff ticket verification, RabbitMQ worker, email/SMS, WebSocket (seat map polls every 3 s), mobile app, payment timeout/webhook, auto-release of unpaid pay-at-cinema seats, cancellation, trailers, posters, language/cinema filters, rate limiting. Payment is simulated; no card data is collected. Unit tests do not cover Redis hold expiry.
## Team split (suggested)
1. Accounts and showtimes. 2. Seats and Redis holds. 3. Pricing, payment, booking. 4. Frontend and tests. Everyone should be able to explain all parts.
