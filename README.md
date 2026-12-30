# Gather · Event Booking & Management

A full stack event discovery and ticket booking app built with React, Django REST Framework, JWT authentication, and SQLite for a simple local setup. Organizers can manage events through the app’s admin studio; Django Admin is available too.

## Features

- Create an account, sign in, and use short lived JWT access tokens.
- Search and filter upcoming published events by category, city, or text.
- View event details and book between 1 and 10 seats.
- Check booking history and cancel a confirmed booking before the event starts.
- Admin studio for event creation and deletion, booking overview, and dashboard totals.
- Django Admin for full event and booking management.
- Capacity checks run inside a database transaction. Active bookings are limited to one per user per event.
- About and Contact pages, a user dashboard, registered-user reporting, per-event statistics, and password changes.
- Booking confirmations include a unique reference and calculated total ticket amount.
- Confirmed bookings include signed QR tickets; admins can scan tickets or enter a booking code, with a persisted scan history.
- Checkout reserves seats for ten minutes, while event availability refreshes in the browser every 15 seconds.
- Sold-out events offer an ordered waitlist. When a booking is cancelled, the first waiting request that fits is automatically booked and emailed.
- Past attendees can rate and review events; confirmed bookings include an `.ics` calendar download.
- Admins can grant organizer access. Organizers can create and manage only their own events and attendee bookings.
- Admin reports export booking data to CSV and track refund status for cancelled paid bookings.
- Event detail pages have shareable links; admin and organizer studios show ticket attendance and booking value.
- Save events to a personal shortlist from event cards or details, then revisit them from the Saved page. Saved events stay in this browser between visits.
- Events can offer separate ticket tiers with their own prices and seat limits. Attendees can apply percentage or fixed-amount promo codes during booking; admins manage tiers and codes in Django Admin.
- Paid bookings support a simulated payment success or failure. Successful and failed attempts save a transaction reference; the demo never asks for card details or charges money.
- Booking confirmation emails use Django's console backend locally; a management command sends 24-hour event reminders.
- PostgreSQL/MySQL connection support, OpenAPI documentation, and a Postman collection.

## Requirements

- Python 3.10 or newer
- Node.js 20.19 or newer
- npm

If `py --version` reports access denied on Windows, install Python from python.org and enable its `py` launcher (or turn off the Microsoft Store Python app execution aliases) before running the backend commands below.

## Start the API

In PowerShell, from the project folder:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate --fake-initial
python manage.py createsuperuser
python manage.py seed_demo
python manage.py runserver
```

The API runs at `http://127.0.0.1:8000/api/`. The Django Admin site is at `http://127.0.0.1:8000/admin/`.
Interactive Swagger docs are available at `http://127.0.0.1:8000/api/docs/`, with the OpenAPI schema at `/api/schema/`. The generated schema file is `docs/openapi.yaml`.

If PowerShell blocks activation, run the virtual environment’s interpreter directly: `..\.venv\Scripts\python.exe -m pip install -r requirements.txt` (from `backend`), and use `..\.venv\Scripts\python.exe manage.py ...` for Django commands.

## Start the web app

Open a second PowerShell window in the project folder:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The frontend expects the API at `http://127.0.0.1:8000/api` by default. To use a different URL, create `frontend/.env.local` with:

```env
VITE_API_URL=http://127.0.0.1:8000/api
```

## Run the production-style stack with Docker

From the project root, run `docker compose up --build`, then open `http://localhost:8080`. Create an admin account in a second terminal with `docker compose exec api python manage.py createsuperuser`. This runs the frontend, Django API, and PostgreSQL in containers.

## Make an admin account

The Django superuser created with `createsuperuser` can sign in to Gather and gets the Admin Studio navigation. Create events there or use Django Admin. New public accounts are regular users.

## Publish the source on GitHub

The workspace is initialized as a local Git repository. After creating a GitHub repository, connect and push it with:

```powershell
git branch -M main
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
git add .
git commit -m "Complete Gather event booking application"
git push -u origin main
```

## API overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register/` | Create a user |
| `POST` | `/api/auth/login/` | Get JWT access and refresh tokens |
| `POST` | `/api/auth/refresh/` | Refresh an access token |
| `GET` | `/api/auth/me/` | Current user |
| `POST` | `/api/auth/password/` | Change password (authenticated) |
| `GET` | `/api/events/` | Browse published upcoming events (`search`, `city`, `category`, `date_from`, and `date_to` filters) |
| `GET` | `/api/categories/` | List event categories |
| `POST`, `PATCH`, `DELETE` | `/api/categories/{id}/` | Manage categories (writes require admin) |
| `POST` | `/api/events/` | Create an event (admin) |
| `GET`, `PATCH`, `DELETE` | `/api/events/{id}/` | Read or manage an event (writes require admin) |
| `POST` | `/api/events/{id}/book/` | Book seats (signed in) |
| `POST` | `/api/events/{id}/hold/` | Hold available seats for ten minutes (signed in) |
| `POST` | `/api/events/{id}/promo/validate/` | Preview a valid promo code against the chosen ticket and quantity |
| `GET` | `/api/bookings/` | Current user’s bookings (`?all=true` for an admin overview) |
| `POST` | `/api/bookings/{id}/cancel/` | Cancel a booking before event start |
| `GET` | `/api/admin/stats/` | Dashboard statistics (admin) |
| `GET` | `/api/admin/users/` | Registered users (admin; optional `search`) |
| `POST` | `/api/admin/check-in/` | Check in a confirmed booking using its QR ticket reference (admin) |
| `GET` | `/api/admin/scans/` | Recent ticket scan history (admin) |
| `GET` | `/api/admin/bookings.csv` | Download booking report as CSV (admin) |
| `POST` | `/api/admin/users/{id}/organizer/` | Grant or remove organizer access (admin) |
| `POST` | `/api/admin/bookings/{id}/refund/` | Update refund tracking status (admin) |
| `GET`, `POST` | `/api/events/{id}/reviews/` | Read reviews or submit an eligible attendee review |
| `POST` | `/api/events/{id}/waitlist/` | Join a full event's waitlist |
| `GET` | `/api/waitlist/` | View your waitlist entries |
| `GET` | `/api/bookings/{id}/calendar.ics` | Download a confirmed booking as an iCalendar file |
| `POST` | `/api/contact/` | Submit a contact message |

All API paths are relative to `/api`. Send authenticated requests with `Authorization: Bearer <access token>`.
Import `postman/Gather-Event-Booking.postman_collection.json` into Postman for ready-to-run example requests.
Run the API regression checks with `python manage.py test events` from `backend`.

The email console prints confirmation messages in the Django terminal. To send real email, set `DJANGO_EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, and `DEFAULT_FROM_EMAIL`. The Docker `jobs` service checks reminders and expired holds every minute. Outside Docker, schedule `python manage.py send_event_reminders` daily and `python manage.py expire_seat_holds` every minute (for example, with Windows Task Scheduler).

## Database configuration

SQLite is ready by default and stores data in `backend/db.sqlite3` for a quick local preview. The app supports PostgreSQL and MySQL through `DATABASE_URL`, as required by the brief. For PostgreSQL, set:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/gather
```

For MySQL, use `mysql://user:password@localhost:3306/gather`. The requirements include the PostgreSQL and MySQL drivers and URL parser. Run migrations after setting the variable. Set `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, and `DJANGO_ALLOWED_HOSTS` before deployment; the default secret is for local development only.

See [the ER diagram](docs/database-schema.md) for database relationships.
Desktop and mobile captures are in `docs/screenshots/`. Open `docs/presentation.html` in a browser for the final presentation deck.

## Notes

- Event image URLs are optional. The UI uses remote Unsplash images as visual fallbacks.
- Payment is simulated for the assignment; no real gateway or card data is used. The organizer role is optional in the brief.
- This starter uses SQLite locally. For high traffic, use PostgreSQL and deploy behind HTTPS.
