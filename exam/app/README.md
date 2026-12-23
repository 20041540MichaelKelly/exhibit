# Slipway Bikes

Bike hire by the harbour. Start it with `PORT=3000 node server.mjs`. Bookings are kept in memory, so every start is a clean one.

- `/` the bikes, `/book?bike=1` the booking form, `/bookings` today's list for staff, `/help`
- `GET /api/bikes`, `GET /api/bookings`, `GET /api/bookings/1/receipt`, `POST /api/bookings`, `POST /api/bookings/1/cancel`

The shop is in Wexford and the server runs on Irish time (`TZ=Europe/Dublin`). Prices are in cents.
