from django.contrib import admin, messages
from django.db.models.deletion import ProtectedError
from .models import Booking, ContactMessage, Event, EventCategory

@admin.register(EventCategory)
class EventCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "description")
    search_fields = ("name",)
    prepopulated_fields = {"slug": ("name",)}
    def delete_model(self, request, obj):
        try:
            super().delete_model(request, obj)
        except ProtectedError:
            self.message_user(request, "This category is attached to events. Reassign those events first.", level=messages.ERROR)

@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "city", "starts_at", "capacity", "is_published")
    list_filter = ("category", "city", "is_published")
    search_fields = ("title", "venue", "city")
    prepopulated_fields = {"slug": ("title",)}

@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "event", "seats", "status", "booked_at")
    list_filter = ("status", "booked_at")
    search_fields = ("user__username", "event__title")

@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    list_display = ("subject", "name", "email", "created_at", "is_resolved")
    list_filter = ("is_resolved", "created_at")
    search_fields = ("name", "email", "subject", "message")
