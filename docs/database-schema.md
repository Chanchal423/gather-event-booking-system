# Gather database schema

The app uses Django’s built-in user table plus the event, event category, booking, and contact tables below. Each event keeps a display category label and a protected foreign-key reference to the managed category row.

```mermaid
erDiagram
    USER ||--o{ BOOKING : places
    EVENT ||--o{ BOOKING : receives
    EVENT ||--o{ EVENT_TICKET_TYPE : offers
    EVENT_TICKET_TYPE o|--o{ BOOKING : selected_for
    EVENT_TICKET_TYPE o|--o{ SEAT_HOLD : held_as
    EVENT o|--o{ PROMO_CODE : discounts
    USER ||--o{ PAYMENT_TRANSACTION : attempts
    EVENT ||--o{ PAYMENT_TRANSACTION : for_event
    BOOKING o|--o| PAYMENT_TRANSACTION : paid_by
    EVENT_CATEGORY ||--o{ EVENT : classifies
    USER o|--o{ EVENT : organizes
    USER ||--o{ EVENT_REVIEW : writes
    EVENT ||--o{ EVENT_REVIEW : receives
    USER ||--o{ EVENT_WAITLIST : joins
    EVENT ||--o{ EVENT_WAITLIST : queues
    USER ||--o{ SEAT_HOLD : holds
    EVENT ||--o{ SEAT_HOLD : reserves
    BOOKING o|--o{ TICKET_SCAN : records
    USER o|--o{ TICKET_SCAN : scans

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
        bigint organizer_id FK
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
    EVENT_TICKET_TYPE {
        bigint id PK
        bigint event_id FK
        string name
        decimal price
        integer capacity
        boolean is_active
    }
    PROMO_CODE {
        bigint id PK
        bigint event_id FK
        string code UK
        string discount_type
        decimal value
        datetime starts_at
        datetime ends_at
        integer max_redemptions
        integer redemptions
        boolean is_active
    }
    BOOKING {
        bigint id PK
        bigint user_id FK
        bigint event_id FK
        integer seats
        bigint ticket_type_id FK
        decimal ticket_price
        string promo_code_used
        decimal discount_amount
        string status
        datetime booked_at
        datetime cancelled_at
        datetime checked_in_at
        bigint checked_in_by_id FK
        string refund_status
        datetime refunded_at
        datetime reminder_sent_at
    }
    PAYMENT_TRANSACTION {
        bigint id PK
        bigint user_id FK
        bigint event_id FK
        bigint booking_id FK
        string transaction_reference UK
        string status
        string payment_method
        decimal amount
        integer seats
        datetime created_at
    }
    EVENT_REVIEW {
        bigint id PK
        bigint user_id FK
        bigint event_id FK
        integer rating
        text comment
        datetime created_at
    }
    EVENT_WAITLIST {
        bigint id PK
        bigint user_id FK
        bigint event_id FK
        integer seats
        string status
        datetime created_at
    }
    SEAT_HOLD {
        bigint id PK
        bigint user_id FK
        bigint event_id FK
        bigint ticket_type_id FK
        integer seats
        string status
        datetime expires_at
    }
    TICKET_SCAN {
        bigint id PK
        bigint booking_id FK
        bigint scanned_by_id FK
        string ticket_reference
        string result
        datetime scanned_at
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
- Confirmed bookings include a QR ticket with the booking reference. Admin check-in records its time and staff user, and each booking can be checked in once.
- Active seat holds count against event capacity for ten minutes and are consumed by a completed booking.
- Ticket scans record successful check-ins, duplicate attempts, cancelled tickets, and invalid tickets.
- Event slugs and usernames are unique.
- Event times are timezone-aware and the end must be after the start.
- Contact messages are separate from account data and contain no payment credentials.

Prices and payment attempt amounts are stored as decimal values. Payment transactions use a simulated method and never store card details.
