from django.core.management.base import BaseCommand
from django.utils import timezone

from events.models import SeatHold
from events.services import promote_waitlist


class Command(BaseCommand):
    help = "Release expired checkout seat holds and promote eligible waitlist entries."

    def handle(self, *args, **options):
        now = timezone.now()
        event_ids = list(SeatHold.objects.filter(status=SeatHold.Status.ACTIVE, expires_at__lte=now).values_list("event_id", flat=True).distinct())
        expired = SeatHold.objects.filter(status=SeatHold.Status.ACTIVE, expires_at__lte=now).update(status=SeatHold.Status.EXPIRED)
        promoted = sum(len(promote_waitlist(event_id)) for event_id in event_ids)
        self.stdout.write(self.style.SUCCESS(f"Released {expired} expired hold(s); promoted {promoted} waitlist booking(s)."))
