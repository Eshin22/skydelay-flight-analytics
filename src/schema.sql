CREATE TABLE IF NOT EXISTS flights (
    flight_date     date NOT NULL,
    carrier         text NOT NULL,
    flight_number   text,
    origin          text NOT NULL,
    origin_city     text,
    dest            text NOT NULL,
    dest_city       text,
    crs_dep_time    int,
    dep_delay       real,
    arr_delay       real,
    cancelled       boolean NOT NULL DEFAULT false,
    cancel_code     text,
    diverted        boolean NOT NULL DEFAULT false,
    distance        real,
    carrier_delay   real,
    weather_delay   real,
    nas_delay       real,
    security_delay  real,
    late_aircraft_delay real
);
CREATE INDEX IF NOT EXISTS ix_flights_date    ON flights (flight_date);
CREATE INDEX IF NOT EXISTS ix_flights_carrier ON flights (carrier);
CREATE INDEX IF NOT EXISTS ix_flights_route   ON flights (origin, dest);

DROP MATERIALIZED VIEW IF EXISTS mv_carrier_stats;
CREATE MATERIALIZED VIEW mv_carrier_stats AS
SELECT carrier, count(*) AS flights,
       round(100.0*avg((arr_delay>=15)::int) FILTER (WHERE NOT cancelled AND NOT diverted),2) AS delay_pct,
       round(avg(arr_delay) FILTER (WHERE NOT cancelled AND NOT diverted)::numeric,2) AS avg_arr_delay,
       round(100.0*avg(cancelled::int),2) AS cancel_pct
FROM flights GROUP BY carrier;

DROP MATERIALIZED VIEW IF EXISTS mv_airport_stats;
CREATE MATERIALIZED VIEW mv_airport_stats AS
SELECT origin AS airport, max(origin_city) AS city, count(*) AS departures,
       round(100.0*avg((dep_delay>=15)::int) FILTER (WHERE NOT cancelled),2) AS dep_delay_pct,
       round(avg(dep_delay) FILTER (WHERE NOT cancelled)::numeric,2) AS avg_dep_delay
FROM flights GROUP BY origin;

DROP MATERIALIZED VIEW IF EXISTS mv_hourly;
CREATE MATERIALIZED VIEW mv_hourly AS
SELECT (crs_dep_time/100) AS hour, count(*) AS flights,
       round(100.0*avg((arr_delay>=15)::int) FILTER (WHERE NOT cancelled AND NOT diverted),2) AS delay_pct
FROM flights WHERE crs_dep_time IS NOT NULL GROUP BY 1 ORDER BY 1;

DROP MATERIALIZED VIEW IF EXISTS mv_daily;
CREATE MATERIALIZED VIEW mv_daily AS
SELECT flight_date, count(*) AS flights,
       round(100.0*avg((arr_delay>=15)::int) FILTER (WHERE NOT cancelled AND NOT diverted),2) AS delay_pct,
       round(100.0*avg(cancelled::int),2) AS cancel_pct
FROM flights GROUP BY flight_date ORDER BY flight_date;

DROP MATERIALIZED VIEW IF EXISTS mv_delay_causes;
CREATE MATERIALIZED VIEW mv_delay_causes AS
SELECT carrier, round(sum(carrier_delay)::numeric) AS carrier_min, round(sum(weather_delay)::numeric) AS weather_min,
       round(sum(nas_delay)::numeric) AS nas_min, round(sum(security_delay)::numeric) AS security_min,
       round(sum(late_aircraft_delay)::numeric) AS late_aircraft_min
FROM flights GROUP BY carrier;
