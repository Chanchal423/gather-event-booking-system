# Gather database schema

The app uses Django’s built-in user table plus the event, event category, booking, and contact tables below. Each event keeps a display category label and a protected foreign-key reference to the managed category row.

```mermaid
erDiagram
    USER ||--o{ BOOKING : places
    EVENT ||--o{ BOOKING : receives
    EVENT_CATEGORY ||--o{ EVENT : classifies

    USER {
        bigint id PK
        string username UK
        string email
        string password_hash
        boolean is_staff
        datetime date_joined
    }
    EVENT {
        bigint id PK
        string slug UK
        string title
        string category
        bigint category_ref_id FK
        string venue
        string city
        datetime starts_at
        datetime ends_at
        integer capacity
        decimal price
        boolean is_published
    }
    EVENT_CATEGORY {
        bigint id PK
        string name UK
        string slug UK
        string description
    }
    BOOKING {
        bigint id PK
        bigint user_id FK
        bigint event_id FK
        integer seats
        string status
        datetime booked_at
        datetime cancelled_at
    }
    CONTACT_MESSAGE {
        bigint id PK
        string name
        string email
        string subject
        text message
        datetime created_at
        boolean is_resolved
    }
```

## Constraints and rules

- Django stores password hashes; raw passwords are never stored.
- Booking rows reference one user and one event through foreign keys.
- A conditional unique constraint permits at most one confirmed booking per user and event. A user may book again after cancelling.
- Seat quantity is validated from 1 through 10.
- Confirmed seats are counted against event capacity inside a transaction.
- Capacity cannot be below already confirmed seats.
- A cancellation changes booking status and releases seats back to event availability.
- Event slugs and usernames are unique.
- Event times are timezone-aware and the end must be after the start.
- Contact messages are separate from account data and contain no payment credentials.

Prices are stored as decimal values. The optional payment entity is not included because simulated payment is optional in the assignment.
