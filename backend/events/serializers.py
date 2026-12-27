from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.utils import timezone
from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from .models import Booking, ContactMessage, Event, EventCategory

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
    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "is_staff")
        read_only_fields = fields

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
    class Meta:
        model = Event
        fields = ("id", "title", "slug", "description", "category", "category_id", "image_url", "venue", "city", "starts_at", "ends_at", "capacity", "price", "is_published", "booked_seats", "available_seats", "created_at")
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
    booking_reference = serializers.SerializerMethodField()
    total_amount = serializers.SerializerMethodField()
    class Meta:
        model = Booking
        fields = ("id", "booking_reference", "event", "event_id", "user_name", "seats", "total_amount", "status", "booked_at", "cancelled_at")
        read_only_fields = ("id", "status", "booked_at", "cancelled_at")
    @extend_schema_field(serializers.CharField())
    def get_booking_reference(self, obj):
        return f"GTH-{obj.pk:06d}"
    @extend_schema_field(serializers.DecimalField(max_digits=12, decimal_places=2))
    def get_total_amount(self, obj):
        return obj.event.price * obj.seats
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
        return attrs
    def create(self, validated_data):
        validated_data["user"] = self.context["request"].user
        return super().create(validated_data)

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
    date_joined = serializers.DateTimeField()

class EventReportSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    category = serializers.CharField()
    capacity = serializers.IntegerField()
    booking_count = serializers.IntegerField()
    confirmed_booking_count = serializers.IntegerField()
    seats_reserved = serializers.IntegerField()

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
    gross_booking_value = serializers.DecimalField(max_digits=14, decimal_places=2)
    by_category = CategoryReportSerializer(many=True)
    by_event = EventReportSerializer(many=True)

class DetailResponseSerializer(serializers.Serializer):
    detail = serializers.CharField()
