# Deployment notes

## Local container run

Copy `.env.example` to `.env`, set a long random `DJANGO_SECRET_KEY`, then run `docker compose up --build` from the project root. The app opens at `http://localhost:8080`; Django API is at `http://localhost:8000/api`. Create an admin with `docker compose exec api python manage.py createsuperuser`. The `jobs` service expires holds and sends due reminders every minute. Local email is printed by the API or jobs container.

## Public hosting

The frontend and backend are separate services. Build the frontend image with `VITE_API_URL` set to the public backend's `/api` URL. Set the backend's `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS` to the public service hostnames, and use a managed PostgreSQL `DATABASE_URL`. Set `DJANGO_DEBUG=false`, a generated `DJANGO_SECRET_KEY`, and SMTP values for actual email. Keep database, SMTP, payment, and webhook secrets in the hosting provider's secret environment settings; never commit `.env`.

Use HTTPS at the hosting provider. Run the `jobs` command as a scheduled worker or background service so seat holds expire and event reminders are sent. Hosting-specific service definitions can be added after choosing the provider.

## Payments

Payment checkouts and actual refund calls require the selected provider's test or live API keys. Configure test keys first, verify booking completion and refund handling in the provider dashboard, then switch to live keys. Provider integration is intentionally not activated without those credentials.
