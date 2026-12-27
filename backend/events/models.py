from django.conf import settings
from django.db import models
from django.utils.text import slugify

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

class Event(models.Model):
    title = models.CharField(max_length=180)
    slug = models.SlugField(max_length=200, unique=True, blank=True)
    description = models.TextField()
    category = models.CharField(max_length=80, default="Community")
    category_ref = models.ForeignKey(EventCategory, on_delete=models.PROTECT, related_name="events", null=True, blank=True)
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
        return self.bookings.filter(status=Booking.Status.CONFIRMED).aggregate(total=models.Sum("seats"))["total"] or 0

    @property
    def available_seats(self):
        return max(0, self.capacity - self.booked_seats)

    def __str__(self):
        return self.title

class Booking(models.Model):
    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="bookings")
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="bookings")
    seats = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.CONFIRMED)
    booked_at = models.DateTimeField(auto_now_add=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-booked_at"]
        constraints = [models.UniqueConstraint(fields=["user", "event"], condition=models.Q(status="confirmed"), name="one_active_booking_per_user_event")]

    def __str__(self):
        return f"{self.user} — {self.event} ({self.status})"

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
