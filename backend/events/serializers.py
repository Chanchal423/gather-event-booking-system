from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core import signing
from django.db.models import Avg
from django.utils import timezone
from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
import base64
import qrcode
from qrcode.image.svg import SvgPathImage
from .models import Booking, ContactMessage, Event, EventCategory, EventReview, EventTicketType, EventWaitlist, OrganizerProfile, PaymentTransaction, SeatHold, TicketScan

User = get_user_model()

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "password")
    def validate_password(self, value):
        validate_password(value)
        return value
    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

class UserSerializer(serializers.ModelSerializer):
    is_organizer = serializers.SerializerMethodField()
    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "is_staff", "is_organizer")
        read_only_fields = fields
    @extend_schema_field(serializers.BooleanField())
    def get_is_organizer(self, obj):
        return OrganizerProfile.objects.filter(user=obj).exists()

class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value
    def validate_new_password(self, value):
        validate_password(value, self.context["request"].user)
        return value
    def save(self, **kwargs):
        user = self.context["request"].user
        user.set_password(self.validated_data["new_password"])
        user.save(update_fields=["password"])
        return user

class EventSerializer(serializers.ModelSerializer):
    booked_seats = serializers.IntegerField(read_only=True)
    available_seats = serializers.IntegerField(read_only=True)
    category_id = serializers.IntegerField(source="category_ref_id", read_only=True, allow_null=True)
    organizer_name = serializers.CharField(source="organizer.username", read_only=True, allow_null=True)
    review_count = serializers.SerializerMethodField()
    average_rating = serializers.SerializerMethodField()
    ticket_types = serializers.SerializerMethodField()
    class Meta:
        model = Event
        fields = ("id", "title", "slug", "description", "category", "category_id", "organizer_name", "image_url", "venue", "city", "starts_at", "ends_at", "capacity", "price", "is_published", "booked_seats", "available_seats", "review_count", "average_rating", "ticket_types", "created_at")
        read_only_fields = ("id", "slug", "booked_seats", "available_seats", "created_at")
    def validate(self, attrs):
        start = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        end = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        capacity = attrs.get("capacity", getattr(self.instance, "capacity", 0))
        if capacity < 1:
            raise serializers.ValidationError({"capacity": "Capacity must be at least 1."})
        if start and end and end <= start:
            raise serializers.ValidationError({"ends_at": "End time must be after start time."})
        if self.instance and capacity < self.instance.booked_seats:
            raise serializers.ValidationError({"capacity": "Capacity cannot be lower than confirmed bookings."})
        return attrs
    @extend_schema_field(serializers.FloatField(allow_null=True))
    def get_average_rating(self, obj):
        value = obj.reviews.aggregate(value=Avg("rating"))["value"]
        return round(value, 1) if value is not None else None
    @extend_schema_field(serializers.IntegerField())
    def get_review_count(self, obj):
        return obj.reviews.count()
    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_ticket_types(self, obj):
        return EventTicketTypeSerializer(obj.ticket_types.filter(is_active=True), many=True).data

class EventTicketTypeSerializer(serializers.ModelSerializer):
    available_seats = serializers.IntegerField(read_only=True)
    class Meta:
        model = EventTicketType
        fields = ("id", "name", "price", "capacity", "available_seats", "is_active")
        read_only_fields = ("id", "available_seats")

class EventCategorySerializer(serializers.ModelSerializer):
    event_count = serializers.IntegerField(read_only=True)
    class Meta:
        model = EventCategory
        fields = ("id", "name", "slug", "description", "event_count")
        read_only_fields = ("id", "slug", "event_count")

class BookingSerializer(serializers.ModelSerializer):
    event = EventSerializer(read_only=True)
    event_id = serializers.PrimaryKeyRelatedField(source="event", queryset=Event.objects.all(), write_only=True)
    user_name = serializers.CharField(source="user.username", read_only=True)
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    ticket_type_name = serializers.CharField(source="ticket_type.name", read_only=True, allow_null=True)
    booking_reference = serializers.SerializerMethodField()
    total_amount = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()
    payment_reference = serializers.SerializerMethodField()
    ticket_type_id = serializers.PrimaryKeyRelatedField(source="ticket_type", queryset=EventTicketType.objects.all(), write_only=True, required=False, allow_null=True)
    ticket_qr = serializers.SerializerMethodField()
    class Meta:
        model = Booking
        fields = ("id", "booking_reference", "event", "event_id", "user_name", "user_id", "seats", "ticket_type_id", "ticket_type_name", "ticket_price", "promo_code_used", "discount_amount", "total_amount", "payment_status", "payment_reference", "status", "booked_at", "cancelled_at", "checked_in_at", "ticket_qr", "refund_status", "refunded_at")
        read_only_fields = ("id", "status", "booked_at", "cancelled_at", "ticket_price", "promo_code_used", "discount_amount")
    @extend_schema_field(serializers.CharField())
    def get_booking_reference(self, obj):
        return f"GTH-{obj.pk:06d}"
    @extend_schema_field(serializers.DecimalField(max_digits=12, decimal_places=2))
    def get_total_amount(self, obj):
        price = obj.ticket_price if obj.ticket_price is not None else obj.event.price
        return max(0, price * obj.seats - obj.discount_amount)
    @extend_schema_field(serializers.CharField())
    def get_payment_status(self, obj):
        try:
            return obj.payment_transaction.status
        except PaymentTransaction.DoesNotExist:
            return "not_required" if self.get_total_amount(obj) == 0 else "not_recorded"
    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_payment_reference(self, obj):
        try:
            return obj.payment_transaction.transaction_reference
        except PaymentTransaction.DoesNotExist:
            return None
    @extend_schema_field(serializers.CharField())
    def get_ticket_qr(self, obj):
        if obj.status != Booking.Status.CONFIRMED:
            return None
        qr = qrcode.QRCode(box_size=5, border=2)
        qr.add_data(signing.dumps({"booking_id": obj.pk}, salt="gather.ticket.v1"))
        qr.make(fit=True)
        svg = qr.make_image(image_factory=SvgPathImage).to_string(encoding="unicode")
        encoded = base64.b64encode(svg.encode("utf-8")).decode("ascii")
        return f"data:image/svg+xml;base64,{encoded}"
    def validate_seats(self, value):
        if value < 1 or value > 10:
            raise serializers.ValidationError("Choose between 1 and 10 seats.")
        return value
    def validate(self, attrs):
        event = attrs["event"]
        if not event.is_published:
            raise serializers.ValidationError({"event_id": "This event is not open for booking."})
        if event.starts_at <= timezone.now():
            raise serializers.ValidationError({"event_id": "This event has already started."})
        if Booking.objects.filter(user=self.context["request"].user, event=event, status=Booking.Status.CONFIRMED).exists():
            raise serializers.ValidationError({"event_id": "You already have an active booking for this event."})
        if attrs["seats"] > event.available_seats:
            raise serializers.ValidationError({"seats": "There are not enough seats available."})
        ticket_type = attrs.get("ticket_type")
        if ticket_type:
            if ticket_type.event_id != event.id or not ticket_type.is_active:
                raise serializers.ValidationError({"ticket_type_id": "Choose an active ticket type for this event."})
            if attrs["seats"] > getattr(ticket_type, "_available_seats_for_booking", ticket_type.available_seats):
                raise serializers.ValidationError({"ticket_type_id": "There are not enough tickets of this type available."})
        elif event.ticket_types.filter(is_active=True).exists():
            raise serializers.ValidationError({"ticket_type_id": "Choose a ticket type for this event."})
        return attrs
    def create(self, validated_data):
        validated_data["user"] = self.context["request"].user
        ticket_type = validated_data.get("ticket_type")
        if ticket_type:
            validated_data["ticket_price"] = ticket_type.price
        else:
            validated_data["ticket_price"] = validated_data["event"].price
        return super().create(validated_data)

class BookingCheckInSerializer(serializers.Serializer):
    booking_reference = serializers.CharField(required=False, allow_blank=True, max_length=32)
    ticket_token = serializers.CharField(required=False, allow_blank=True, max_length=160)
    def validate(self, attrs):
        if not attrs.get("booking_reference") and not attrs.get("ticket_token"):
            raise serializers.ValidationError("Provide a booking reference or signed QR ticket.")
        return attrs

class EventReviewSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    class Meta:
        model = EventReview
        fields = ("id", "username", "rating", "comment", "created_at")
        read_only_fields = ("id", "username", "created_at")
    def validate_rating(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError("Rating must be between 1 and 5.")
        return value

class EventWaitlistSerializer(serializers.ModelSerializer):
    event_title = serializers.CharField(source="event.title", read_only=True)
    class Meta:
        model = EventWaitlist
        fields = ("id", "event", "event_title", "seats", "status", "created_at")
        read_only_fields = ("id", "status", "created_at")

class WaitlistJoinSerializer(serializers.Serializer):
    seats = serializers.IntegerField(min_value=1, max_value=10, default=1)

class PromoCodeValidationSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=32)
    seats = serializers.IntegerField(min_value=1, max_value=10, default=1)
    ticket_type_id = serializers.IntegerField(required=False, allow_null=True)

class PromoCodePreviewSerializer(serializers.Serializer):
    code = serializers.CharField()
    discount_amount = serializers.DecimalField(max_digits=10, decimal_places=2)
    total_amount = serializers.DecimalField(max_digits=10, decimal_places=2)

class EventBookingRequestSerializer(serializers.Serializer):
    seats = serializers.IntegerField(min_value=1, max_value=10, default=1)
    hold_id = serializers.IntegerField(required=False)
    ticket_type_id = serializers.IntegerField(required=False, allow_null=True)
    promo_code = serializers.CharField(max_length=32, required=False, allow_blank=True)
    payment_outcome = serializers.ChoiceField(choices=("successful", "failed"), required=False, default="successful")

class PaymentFailureSerializer(serializers.Serializer):
    detail = serializers.CharField()
    payment_status = serializers.CharField()
    payment_reference = serializers.CharField()
    amount = serializers.DecimalField(max_digits=10, decimal_places=2)

class SeatHoldSerializer(serializers.ModelSerializer):
    ticket_type_id = serializers.IntegerField(read_only=True, allow_null=True)
    class Meta:
        model = SeatHold
        fields = ("id", "ticket_type_id", "seats", "status", "created_at", "expires_at")
        read_only_fields = fields

class TicketScanSerializer(serializers.ModelSerializer):
    booking_reference = serializers.SerializerMethodField()
    username = serializers.CharField(source="scanned_by.username", read_only=True, allow_null=True)
    class Meta:
        model = TicketScan
        fields = ("id", "booking_reference", "username", "result", "details", "scanned_at")
    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_booking_reference(self, obj):
        return f"GTH-{obj.booking_id:06d}" if obj.booking_id else None

class OrganizerAccessSerializer(serializers.Serializer):
    is_organizer = serializers.BooleanField()

class RefundStatusSerializer(serializers.Serializer):
    refund_status = serializers.ChoiceField(choices=("requested", "processing", "refunded", "rejected"))

class ContactMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ("id", "name", "email", "subject", "message", "created_at")
        read_only_fields = ("id", "created_at")

class AdminUserSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    first_name = serializers.CharField(allow_blank=True)
    last_name = serializers.CharField(allow_blank=True)
    email = serializers.EmailField(allow_blank=True)
    is_staff = serializers.BooleanField()
    is_organizer = serializers.SerializerMethodField()
    date_joined = serializers.DateTimeField()
    @extend_schema_field(serializers.BooleanField())
    def get_is_organizer(self, obj):
        return OrganizerProfile.objects.filter(user=obj).exists()

class EventReportSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    category = serializers.CharField()
    capacity = serializers.IntegerField()
    booking_count = serializers.IntegerField()
    confirmed_booking_count = serializers.IntegerField()
    seats_reserved = serializers.IntegerField()
    checked_in_bookings = serializers.IntegerField()
    tickets_checked_in = serializers.IntegerField()

class CategoryReportSerializer(serializers.Serializer):
    category = serializers.CharField()
    count = serializers.IntegerField()

class AdminStatsSerializer(serializers.Serializer):
    total_users = serializers.IntegerField()
    total_events = serializers.IntegerField()
    upcoming_events = serializers.IntegerField()
    total_bookings = serializers.IntegerField()
    confirmed_bookings = serializers.IntegerField()
    cancelled_bookings = serializers.IntegerField()
    tickets_reserved = serializers.IntegerField()
    checked_in_bookings = serializers.IntegerField()
    tickets_checked_in = serializers.IntegerField()
    gross_booking_value = serializers.DecimalField(max_digits=14, decimal_places=2)
    by_category = CategoryReportSerializer(many=True)
    by_event = EventReportSerializer(many=True)

class DetailResponseSerializer(serializers.Serializer):
    detail = serializers.CharField()
