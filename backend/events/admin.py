from django.contrib import admin, messages
from django.db.models.deletion import ProtectedError
from .models import Booking, ContactMessage, Event, EventCategory, EventReview, EventTicketType, EventWaitlist, OrganizerProfile, PaymentTransaction, PromoCode, SeatHold, TicketScan

class EventTicketTypeInline(admin.TabularInline):
    model = EventTicketType
    extra = 1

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
    list_display = ("title", "category", "city", "starts_at", "capacity", "organizer", "is_published")
    list_filter = ("category", "city", "is_published")
    search_fields = ("title", "venue", "city")
    prepopulated_fields = {"slug": ("title",)}
    inlines = (EventTicketTypeInline,)

@admin.register(PromoCode)
class PromoCodeAdmin(admin.ModelAdmin):
    list_display = ("code", "event", "discount_type", "value", "is_active", "redemptions", "max_redemptions", "ends_at")
    list_filter = ("is_active", "discount_type")
    search_fields = ("code", "event__title")

@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "event", "seats", "status", "refund_status", "checked_in_at", "booked_at")
    list_filter = ("status", "refund_status", "booked_at")
    search_fields = ("user__username", "event__title")

@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    list_display = ("transaction_reference", "user", "event", "status", "amount", "payment_method", "created_at")
    list_filter = ("status", "payment_method", "created_at")
    search_fields = ("transaction_reference", "user__username", "event__title")
    readonly_fields = ("user", "event", "booking", "transaction_reference", "status", "payment_method", "amount", "seats", "created_at")

@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    list_display = ("subject", "name", "email", "created_at", "is_resolved")
    list_filter = ("is_resolved", "created_at")
    search_fields = ("name", "email", "subject", "message")

@admin.register(OrganizerProfile)
class OrganizerProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "approved_at")
    search_fields = ("user__username", "user__email")

@admin.register(EventWaitlist)
class EventWaitlistAdmin(admin.ModelAdmin):
    list_display = ("event", "user", "seats", "status", "created_at")
    list_filter = ("status", "event")

@admin.register(EventReview)
class EventReviewAdmin(admin.ModelAdmin):
    list_display = ("event", "user", "rating", "created_at")
    list_filter = ("rating", "created_at")

@admin.register(SeatHold)
class SeatHoldAdmin(admin.ModelAdmin):
    list_display = ("event", "user", "seats", "status", "expires_at")
    list_filter = ("status", "event")

@admin.register(TicketScan)
class TicketScanAdmin(admin.ModelAdmin):
    list_display = ("ticket_reference", "booking", "scanned_by", "result", "scanned_at")
    list_filter = ("result", "scanned_at")
    readonly_fields = ("booking", "scanned_by", "ticket_reference", "result", "details", "scanned_at")
