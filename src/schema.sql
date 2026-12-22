CREATE TABLE IF NOT EXISTS users(id serial PRIMARY KEY, email text UNIQUE NOT NULL, password text NOT NULL);
CREATE TABLE IF NOT EXISTS showtimes(id serial PRIMARY KEY, movie text NOT NULL, info text NOT NULL, hall text NOT NULL, starts timestamp NOT NULL, UNIQUE(hall,starts));
CREATE TABLE IF NOT EXISTS bookings(ref text PRIMARY KEY, user_id int NOT NULL REFERENCES users, showtime_id int NOT NULL REFERENCES showtimes, status text NOT NULL CHECK(status IN('confirmed','reserved')), total int NOT NULL, method text NOT NULL);
CREATE TABLE IF NOT EXISTS booking_seats(ref text NOT NULL REFERENCES bookings ON DELETE CASCADE, showtime_id int NOT NULL REFERENCES showtimes, seat text NOT NULL, type text NOT NULL, UNIQUE(showtime_id,seat));
INSERT INTO showtimes(movie,info,hall,starts) SELECT m, i, h, date_trunc('day',now()) + d * interval '1 day' + t::interval
FROM (VALUES ('Desert Signal','Sci-Fi · 2h 10m · PG-13','Hall 3'),('The Last Reel','Drama · 1h 55m · PG','Hall 1'),('Nile Heist','Action · 2h 5m · PG-13','Hall 2'),('Paper Kites','Family · 1h 40m · G','Hall 4')) v(m,i,h), generate_series(1,4) d, (VALUES('16:00'),('18:30'),('21:00')) s(t)
ON CONFLICT DO NOTHING;
