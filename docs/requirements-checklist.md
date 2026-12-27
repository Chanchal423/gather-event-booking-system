# Project requirement checklist

## Application requirements

- [x] Responsive React home/discovery, About, Contact, event detail, registration/login, user dashboard, bookings/history, booking confirmation, admin dashboard, event editing, and booking management views.
- [x] JWT registration, login, refresh, logout, current profile, and authenticated password change.
- [x] Role checks for event/category writes and admin reports/user lists.
- [x] Event search by title, description, and venue; filter by category, city, and date range.
- [x] Event category table and category API, with event/category foreign keys.
- [x] Ticket quantity, total price, unique booking reference, confirmation/status, capacity validation, booking history, and eligible cancellation.
- [x] Admin event availability, user list, all bookings, booking cancellation, totals, confirmed/cancelled counts, and per-event statistics.
- [x] Contact messages saved and reviewable in Django Admin.
- [x] PostgreSQL/MySQL connection support; SQLite remains the local preview default.
- [x] OpenAPI schema and Swagger UI.
- [x] Postman collection and Django API regression checks.

## Project deliverables

- [x] React and Django source code.
- [x] Database schema and ER diagram: `database-schema.md`.
- [x] Postman collection: `../postman/Gather-Event-Booking.postman_collection.json`.
- [x] README setup guide.
- [x] Application screenshots: `screenshots/`.
- [x] Presentation deck: `presentation.html` (open in a browser; use arrow keys to move between slides).
- [x] Local Git repository initialized.
- [ ] GitHub remote repository and push. This needs the user’s GitHub destination and credentials.

## Optional features

Payment simulation and the organizer role are optional in the brief and are not part of this build. No card data is requested or stored.
