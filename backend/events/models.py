from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify
import uuid

def new_payment_reference():
    return f"GTH-PAY-{uuid.uuid4().hex[:12].upper()}"

class EventCategory(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=100, unique=True, blank=True)
    description = models.CharField(max_length=240, blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "event categories"

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name) or "category"
            candidate, suffix = base, 2
            while EventCategory.objects.filter(slug=candidate).exclude(pk=self.pk).exists():
                candidate, suffix = f"{base}-{suffix}", suffix + 1
            self.slug = candidate
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

class OrganizerProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="organizer_profile")
    approved_at = models.DateTimeField(auto_now_add=True)
    def __str__(self):
        return f"Organizer: {self.user}"

class Event(models.Model):
    title = models.CharField(max_length=180)
    slug = models.SlugField(max_length=200, unique=True, blank=True)
    description = models.TextField()
    category = models.CharField(max_length=80, default="Community")
    category_ref = models.ForeignKey(EventCategory, on_delete=models.PROTECT, related_name="events", null=True, blank=True)
    organizer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, related_name="organized_events", null=True, blank=True)
    image_url = models.URLField(blank=True)
    venue = models.CharField(max_length=220)
    city = models.CharField(max_length=100)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    capacity = models.PositiveIntegerField()
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_published = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["starts_at"]

    def save(self, *args, **kwargs):
        if self.category:
            category, _ = EventCategory.objects.get_or_create(name=self.category.strip())
            self.category_ref = category
        if not self.slug:
            base = slugify(self.title) or "event"
            candidate, suffix = base, 2
            while Event.objects.filter(slug=candidate).exclude(pk=self.pk).exists():
                candidate, suffix = f"{base}-{suffix}", suffix + 1
            self.slug = candidate
        super().save(*args, **kwargs)

    @property
    def booked_seats(self):
        if hasattr(self, "_booked_seats"):
            return self._booked_seats
        confirmed = self.bookings.filter(status=Booking.Status.CONFIRMED).aggregate(total=models.Sum("seats"))["total"] or 0
        held = SeatHold.objects.filter(event=self, status=SeatHold.Status.ACTIVE, expires_at__gt=timezone.now()).aggregate(total=models.Sum("seats"))["total"] or 0
        return confirmed + held

    @property
    def available_seats(self):
        return max(0, self.capacity - self.booked_seats)

    def __str__(self):
        return self.title

class EventTicketType(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="ticket_types")
    name = models.CharField(max_length=80)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    capacity = models.PositiveIntegerField()
    is_active = models.BooleanField(default=True)
    class Meta:
        ordering = ["price", "name"]
        constraints = [models.UniqueConstraint(fields=["event", "name"], name="unique_event_ticket_type_name")]
    @property
    def booked_seats(self):
        if hasattr(self, "_booked_seats"):
            return self._booked_seats
        booked = self.bookings.filter(status=Booking.Status.CONFIRMED).aggregate(total=models.Sum("seats"))["total"] or 0
        held = SeatHold.objects.filter(ticket_type=self, status=SeatHold.Status.ACTIVE, expires_at__gt=timezone.now()).aggregate(total=models.Sum("seats"))["total"] or 0
        return booked + held
    @property
    def available_seats(self):
        if hasattr(self, "_available_seats_for_booking"):
            return self._available_seats_for_booking
        return max(0, self.capacity - self.booked_seats)
    def __str__(self):
        return f"{self.event.title}: {self.name}"

class PromoCode(models.Model):
    class DiscountType(models.TextChoices):
        PERCENT = "percent", "Percent"
        FIXED = "fixed", "Fixed amount"
    code = models.CharField(max_length=32, unique=True)
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="promo_codes", null=True, blank=True, help_text="Leave blank to allow this code for all events.")
    discount_type = models.CharField(max_length=10, choices=DiscountType.choices, default=DiscountType.PERCENT)
    value = models.DecimalField(max_digits=8, decimal_places=2)
    is_active = models.BooleanField(default=True)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    max_redemptions = models.PositiveIntegerField(null=True, blank=True)
    redemptions = models.PositiveIntegerField(default=0)
    class Meta:
        ordering = ["code"]
    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
    def __str__(self):
        return self.code

class Booking(models.Model):
    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="bookings")
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="bookings")
    seats = models.PositiveSmallIntegerField(default=1)
    ticket_type = models.ForeignKey(EventTicketType, on_delete=models.SET_NULL, null=True, blank=True, related_name="bookings")
    ticket_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    promo_code_used = models.CharField(max_length=32, blank=True)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.CONFIRMED)
    booked_at = models.DateTimeField(auto_now_add=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    checked_in_at = models.DateTimeField(null=True, blank=True)
    checked_in_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="checked_in_bookings")
    reminder_sent_at = models.DateTimeField(null=True, blank=True)
    refund_status = models.CharField(max_length=20, choices=[("not_applicable", "Not applicable"), ("not_requested", "Not requested"), ("requested", "Requested"), ("processing", "Processing"), ("refunded", "Refunded"), ("rejected", "Rejected")], default="not_requested")
    refunded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-booked_at"]
        constraints = [models.UniqueConstraint(fields=["user", "event"], condition=models.Q(status="confirmed"), name="one_active_booking_per_user_event")]

    @property
    def final_amount(self):
        price = self.ticket_price if self.ticket_price is not None else self.event.price
        return max(0, price * self.seats - self.discount_amount)

    def __str__(self):
        return f"{self.user} — {self.event} ({self.status})"

class PaymentTransaction(models.Model):
    class Status(models.TextChoices):
        SUCCESSFUL = "successful", "Successful"
        FAILED = "failed", "Failed"
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="simulated_payments")
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="simulated_payments")
    booking = models.OneToOneField(Booking, on_delete=models.SET_NULL, null=True, blank=True, related_name="payment_transaction")
    transaction_reference = models.CharField(max_length=32, unique=True, default=new_payment_reference)
    status = models.CharField(max_length=12, choices=Status.choices)
    payment_method = models.CharField(max_length=24, default="simulation")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    seats = models.PositiveSmallIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ["-created_at"]
    def __str__(self):
        return f"{self.transaction_reference} / {self.status}"

class SeatHold(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        CONSUMED = "consumed", "Consumed"
        RELEASED = "released", "Released"
        EXPIRED = "expired", "Expired"
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="seat_holds")
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="seat_holds")
    ticket_type = models.ForeignKey(EventTicketType, on_delete=models.CASCADE, null=True, blank=True, related_name="seat_holds")
    seats = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    class Meta:
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "event"], condition=models.Q(status="active"), name="one_active_hold_per_user_event")]
    def __str__(self):
        return f"{self.user} holding {self.seats} for {self.event}"

class EventWaitlist(models.Model):
    class Status(models.TextChoices):
        WAITING = "waiting", "Waiting"
        BOOKED = "booked", "Booked"
        CANCELLED = "cancelled", "Cancelled"
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="event_waitlist_entries")
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="waitlist_entries")
    seats = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.WAITING)
    created_at = models.DateTimeField(auto_now_add=True)
    booking = models.OneToOneField(Booking, on_delete=models.SET_NULL, null=True, blank=True, related_name="waitlist_entry")
    class Meta:
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "event"], condition=models.Q(status="waiting"), name="one_waiting_entry_per_user_event")]
    def __str__(self):
        return f"{self.user} waiting for {self.event}"

class EventReview(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="event_reviews")
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="reviews")
    rating = models.PositiveSmallIntegerField()
    comment = models.TextField(max_length=1200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "event"], name="one_review_per_user_event")]
    def __str__(self):
        return f"{self.rating}/5 review for {self.event}"

class TicketScan(models.Model):
    class Result(models.TextChoices):
        CHECKED_IN = "checked_in", "Checked in"
        ALREADY_USED = "already_used", "Already used"
        CANCELLED = "cancelled", "Cancelled booking"
        INVALID = "invalid", "Invalid ticket"
    booking = models.ForeignKey(Booking, on_delete=models.SET_NULL, null=True, blank=True, related_name="scan_history")
    scanned_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="ticket_scans")
    ticket_reference = models.CharField(max_length=160, blank=True)
    result = models.CharField(max_length=16, choices=Result.choices)
    details = models.CharField(max_length=240, blank=True)
    scanned_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ["-scanned_at"]
    def __str__(self):
        return f"{self.ticket_reference or 'Unknown ticket'} · {self.result}"

class ContactMessage(models.Model):
    name = models.CharField(max_length=120)
    email = models.EmailField()
    subject = models.CharField(max_length=180)
    message = models.TextField(max_length=4000)
    created_at = models.DateTimeField(auto_now_add=True)
    is_resolved = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.subject} — {self.email}"
