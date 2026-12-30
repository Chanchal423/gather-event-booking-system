from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from .models import Booking, Event, EventWaitlist


def booking_email(booking, subject="Your Gather ticket is confirmed", intro="Your booking is confirmed."):
    recipient = booking.user.email
    if not recipient:
        return False
    event = booking.event
    body = (
        f"Hi {booking.user.first_name or booking.user.username},\n\n{intro}\n\n"
        f"Event: {event.title}\nWhen: {timezone.localtime(event.starts_at).strftime('%A, %d %B %Y at %I:%M %p')}\n"
        f"Where: {event.venue}, {event.city}\nTickets: {booking.seats}\n"
        f"Booking reference: GTH-{booking.pk:06d}\n\n"
        "Open Gather and show your QR ticket at the event entrance."
    )
    return send_mail(subject, body, None, [recipient], fail_silently=True)


def promote_waitlist(event_id):
    """Turn the earliest fitting waitlist entry into a confirmed booking."""
    promoted = []
    with transaction.atomic():
        event = Event.objects.select_for_update().get(pk=event_id)
        entries = EventWaitlist.objects.select_for_update().filter(
            event=event, status=EventWaitlist.Status.WAITING
        ).select_related("user").order_by("created_at")
        for entry in entries:
            if entry.seats > event.available_seats:
                continue
            if Booking.objects.filter(user=entry.user, event=event, status=Booking.Status.CONFIRMED).exists():
                entry.status = EventWaitlist.Status.CANCELLED
                entry.save(update_fields=["status"])
                continue
            booking = Booking.objects.create(user=entry.user, event=event, seats=entry.seats)
            entry.status = EventWaitlist.Status.BOOKED
            entry.booking = booking
            entry.save(update_fields=["status", "booking"])
            promoted.append(booking)
    for booking in promoted:
        booking_email(booking, "A spot opened up — your Gather ticket is ready", "A spot opened up and we booked it for you from the waitlist.")
    return promoted
