from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from events.models import Booking
from events.services import booking_email


class Command(BaseCommand):
    help = "Email ticket holders whose events start in the next 24 hours."

    def handle(self, *args, **options):
        now = timezone.now()
        due = Booking.objects.select_related("user", "event").filter(
            status=Booking.Status.CONFIRMED,
            reminder_sent_at__isnull=True,
            event__starts_at__gt=now,
            event__starts_at__lte=now + timedelta(hours=24),
            user__email__gt="",
        )
        sent = 0
        for booking in due:
            if booking_email(booking, "Your Gather event is coming up tomorrow", "A quick reminder that your event is coming up in the next 24 hours."):
                booking.reminder_sent_at = now
                booking.save(update_fields=["reminder_sent_at"])
                sent += 1
        self.stdout.write(self.style.SUCCESS(f"Sent {sent} event reminder(s)."))
