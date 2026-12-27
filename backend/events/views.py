from django.db import transaction
from django.contrib.auth import get_user_model
from django.db.models import Count, IntegerField, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import CreateAPIView, RetrieveAPIView
from rest_framework.response import Response
from rest_framework.views import APIView
from drf_spectacular.utils import OpenApiParameter, OpenApiTypes, extend_schema, extend_schema_view
from .models import Booking, ContactMessage, Event, EventCategory
from .serializers import AdminStatsSerializer, AdminUserSerializer, BookingSerializer, ChangePasswordSerializer, ContactMessageSerializer, DetailResponseSerializer, EventCategorySerializer, EventSerializer, RegisterSerializer, UserSerializer

class IsAdminOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.method in permissions.SAFE_METHODS or bool(request.user and request.user.is_staff)

class RegisterView(CreateAPIView):
    queryset = get_user_model().objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]

class MeView(RetrieveAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]
    def get_object(self):
        return self.request.user

class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    @extend_schema(request=ChangePasswordSerializer, responses={200: DetailResponseSerializer})
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"detail": "Password changed successfully."})

@extend_schema_view(list=extend_schema(parameters=[
    OpenApiParameter("search", OpenApiTypes.STR, description="Search event title, description, or venue."),
    OpenApiParameter("category", OpenApiTypes.STR, description="Exact category name."),
    OpenApiParameter("city", OpenApiTypes.STR, description="Partial city name."),
    OpenApiParameter("date_from", OpenApiTypes.DATE, description="Include events starting on or after this date."),
    OpenApiParameter("date_to", OpenApiTypes.DATE, description="Include events starting on or before this date."),
]))
class EventViewSet(viewsets.ModelViewSet):
    serializer_class = EventSerializer
    permission_classes = [IsAdminOrReadOnly]
    def get_queryset(self):
        qs = Event.objects.all().annotate(_booked_seats=Coalesce(Sum("bookings__seats", filter=Q(bookings__status=Booking.Status.CONFIRMED)), Value(0), output_field=IntegerField()))
        if not (self.request.user and self.request.user.is_staff):
            qs = qs.filter(is_published=True, starts_at__gte=timezone.now())
        category = self.request.query_params.get("category")
        search = self.request.query_params.get("search")
        city = self.request.query_params.get("city")
        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")
        if category: qs = qs.filter(category__iexact=category)
        if city: qs = qs.filter(city__icontains=city)
        if search: qs = qs.filter(Q(title__icontains=search) | Q(description__icontains=search) | Q(venue__icontains=search))
        parsed_from = parse_date(date_from) if date_from else None
        parsed_to = parse_date(date_to) if date_to else None
        if date_from and not parsed_from:
            raise ValidationError({"date_from": "Use YYYY-MM-DD format."})
        if date_to and not parsed_to:
            raise ValidationError({"date_to": "Use YYYY-MM-DD format."})
        if parsed_from and parsed_to and parsed_to < parsed_from:
            raise ValidationError({"date_to": "End date must be on or after start date."})
        if parsed_from: qs = qs.filter(starts_at__date__gte=parsed_from)
        if parsed_to: qs = qs.filter(starts_at__date__lte=parsed_to)
        return qs.distinct()
    def perform_create(self, serializer):
        serializer.save()
    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def book(self, request, pk=None):
        with transaction.atomic():
            event = Event.objects.select_for_update().filter(pk=pk).first()
            if not event or not event.is_published:
                return Response({"detail": "Event not found."}, status=status.HTTP_404_NOT_FOUND)
            data = {"event_id": event.pk, "seats": request.data.get("seats", 1)}
            serializer = BookingSerializer(data=data, context={"request": request})
            serializer.is_valid(raise_exception=True)
            booking = serializer.save()
            return Response(BookingSerializer(booking, context={"request": request}).data, status=status.HTTP_201_CREATED)

class EventCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = EventCategorySerializer
    permission_classes = [IsAdminOrReadOnly]
    queryset = EventCategory.objects.annotate(event_count=Count("events"))
    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({"detail": "This category is assigned to events. Reassign those events before deleting it."}, status=status.HTTP_400_BAD_REQUEST)

class BookingViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Booking.objects.all()
    serializer_class = BookingSerializer
    permission_classes = [permissions.IsAuthenticated]
    def get_queryset(self):
        qs = Booking.objects.select_related("event", "user")
        if self.request.user.is_staff and self.request.query_params.get("all") == "true":
            return qs
        qs = qs.filter(user=self.request.user)
        booking_status = self.request.query_params.get("status")
        if booking_status in Booking.Status.values:
            qs = qs.filter(status=booking_status)
        return qs
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        booking = self.get_object()
        if booking.status != Booking.Status.CONFIRMED:
            return Response({"detail": "This booking is already cancelled."}, status=status.HTTP_400_BAD_REQUEST)
        if booking.event.starts_at <= timezone.now():
            return Response({"detail": "Bookings cannot be cancelled after an event starts."}, status=status.HTTP_400_BAD_REQUEST)
        booking.status = Booking.Status.CANCELLED
        booking.cancelled_at = timezone.now()
        booking.save(update_fields=["status", "cancelled_at"])
        return Response(BookingSerializer(booking, context={"request": request}).data)

class AdminStatsView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(responses=AdminStatsSerializer)
    def get(self, request):
        events = Event.objects.all()
        bookings = Booking.objects.all()
        confirmed = bookings.filter(status=Booking.Status.CONFIRMED)
        seats = confirmed.aggregate(total=Sum("seats"))["total"] or 0
        event_rows = events.annotate(
            booking_count=Count("bookings"),
            confirmed_booking_count=Count("bookings", filter=Q(bookings__status=Booking.Status.CONFIRMED)),
            seats_reserved=Coalesce(Sum("bookings__seats", filter=Q(bookings__status=Booking.Status.CONFIRMED)), Value(0), output_field=IntegerField()),
        ).values("id", "title", "category", "capacity", "booking_count", "confirmed_booking_count", "seats_reserved")
        return Response({
            "total_users": get_user_model().objects.count(),
            "total_events": events.count(), "upcoming_events": events.filter(starts_at__gte=timezone.now(), is_published=True).count(),
            "total_bookings": bookings.count(), "confirmed_bookings": confirmed.count(),
            "cancelled_bookings": bookings.filter(status=Booking.Status.CANCELLED).count(), "tickets_reserved": seats,
            "gross_booking_value": sum((b.event.price * b.seats for b in confirmed.select_related("event")), start=0),
            "by_category": list(events.values("category").annotate(count=Count("id")).order_by("category")),
            "by_event": list(event_rows.order_by("title")),
        })

class AdminUsersView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(parameters=[OpenApiParameter("search", OpenApiTypes.STR, description="Search username, name, or email.")], responses=AdminUserSerializer(many=True))
    def get(self, request):
        users = get_user_model().objects.order_by("-date_joined").values("id", "username", "first_name", "last_name", "email", "is_staff", "date_joined")
        search = request.query_params.get("search")
        if search:
            users = users.filter(Q(username__icontains=search) | Q(email__icontains=search) | Q(first_name__icontains=search) | Q(last_name__icontains=search))
        return Response(list(users[:200]))

class ContactMessageView(CreateAPIView):
    queryset = ContactMessage.objects.all()
    serializer_class = ContactMessageSerializer
    permission_classes = [permissions.AllowAny]
