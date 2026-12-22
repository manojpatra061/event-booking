<!-- TODO: Replace `http://localhost:3000` with `rendercom...` -->

## Public Endpoints

- All events: GET `http://localhost:3000/events`
- Events with term `startup` in title: GET `http://localhost:3000/events?q=startup`
- Single Event (using event id): GET `http://localhost:3000/events/seed-event-3`
-

## Organizer Endpoints

**REQUIRED: login as an organizer**

- POST `http://localhost:3000/api/auth/sign-in/email`
- json `{ "email": "org1@seed.test", "password": "Password123!" }`

**Verify if you are logged in as an organizer:**

- Expect a cookie (`better-auth.session_token`) and the response.role is `ORGANIZER`
- GET `http://localhost:3000/api/auth/get-session` get current session

---

- Update an event (only for organizer): PATCH `http://localhost:3000/events/seed-event-1` `{"price": 10000}`
- Attendees of organizer's event (`seed-event-1`): GET `http://localhost:3000/events/seed-event-1/bookings`

## Customer Endpoints

**REQUIRED: login as a customer**

- POST `http://localhost:3000/api/auth/sign-in/email`
- json `{ "email": "cust1@seed.test", "password": "Password123!" }`

**Verify if you are logged in as an customer:**

- Expect a cookie (`better-auth.session_token`) and the response.role is `CUSTOMER`
- GET `http://localhost:3000/api/auth/get-session` get current session

---

- My bookings: GET `http://localhost:3000/bookings`
- Booking a ticket for an event(`seed-event-1`): POST `http://localhost:3000/bookings` json `{ "eventId": "seed-event-1", "quantity": 1 }`

---

## Getting started

1. Start Redis server (using docker): `docker run -d --name redis -p 6379:6379 redis`
   - exposing Redis URL `redis://localhost:6379`