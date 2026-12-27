# Final project presentation outline

Use this as a slide-by-slide speaking guide. Add screenshots from your running app before presenting.

## Slide 1 — Gather

Event Booking & Management System. Presenter name, course or internship, and date.

## Slide 2 — Problem and goal

People need one place to discover local events, reserve seats, and keep track of plans. Organizers need event capacity, booking visibility, and useful totals.

## Slide 3 — Roles and workflows

- Visitor: browse, search, filter, and inspect an event.
- User: register, sign in, book tickets, view booking history, and cancel an eligible booking.
- Administrator: create, update, publish, or remove events; inspect users and bookings; review dashboard statistics.

## Slide 4 — Architecture

React and CSS frontend → REST API → Django REST Framework → SQLite for local preview or PostgreSQL/MySQL for deployment. JWT protects account and booking operations. Swagger documents the API.

## Slide 5 — Data model

Walk through the ER diagram in `database-schema.md`: users own bookings; events receive bookings; each booking stores its quantity and state.

## Slide 6 — Booking and capacity rules

Show event search and detail, ticket quantity and total, booking reference, confirmation, and cancellation. Explain that confirmed bookings reserve capacity and cancellation releases it.

## Slide 7 — Admin workspace

Show event management, user list, booking management, availability, totals, and per-event statistics.

## Slide 8 — API and validation

Demonstrate login, event list filters, booking creation, cancellation, and admin statistics through Swagger or the Postman collection. Cover validation and authorization.

## Slide 9 — Responsive UI and security

Show a desktop and mobile view. Explain password hashing, password validation, JWT access/refresh, role checks, CORS, and why the app never collects card details.

## Slide 10 — Wrap up

Summarize what works, note that real payment is out of scope, and discuss future work such as payment simulation and organizer accounts.
