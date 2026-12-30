import csv
from decimal import Decimal, ROUND_HALF_UP
from datetime import timedelta, timezone as dt_timezone
from django.core import signing
from django.db import transaction
from django.contrib.auth import get_user_model
from django.db.models import Count, IntegerField, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from django.shortcuts import get_object_or_404
from django.http import HttpResponse
from django.utils.dateparse import parse_date
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import CreateAPIView, RetrieveAPIView
from rest_framework.response import Response
from rest_framework.views import APIView
from drf_spectacular.utils import OpenApiParameter, OpenApiTypes, extend_schema, extend_schema_view
from .models import Booking, ContactMessage, Event, EventCategory, EventReview, EventTicketType, EventWaitlist, OrganizerProfile, PaymentTransaction, PromoCode, SeatHold, TicketScan
from .serializers import AdminStatsSerializer, AdminUserSerializer, BookingCheckInSerializer, BookingSerializer, ChangePasswordSerializer, ContactMessageSerializer, DetailResponseSerializer, EventBookingRequestSerializer, EventCategorySerializer, EventReviewSerializer, EventSerializer, EventWaitlistSerializer, OrganizerAccessSerializer, PaymentFailureSerializer, PromoCodePreviewSerializer, PromoCodeValidationSerializer, RefundStatusSerializer, RegisterSerializer, SeatHoldSerializer, TicketScanSerializer, UserSerializer, WaitlistJoinSerializer
from .services import booking_email, promote_waitlist

def promo_discount(promo, subtotal):
    if promo.discount_type == PromoCode.DiscountType.PERCENT:
        amount = subtotal * promo.value / Decimal("100")
    else:
        amount = promo.value
    return min(subtotal, amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

def promo_error(promo, event, now):
    if not promo or not promo.is_active:
        return "That promo code is invalid or inactive."
    if promo.event_id and promo.event_id != event.id:
        return "That promo code does not apply to this event."
    if promo.starts_at and now < promo.starts_at:
        return "That promo code is not active yet."
    if promo.ends_at and now > promo.ends_at:
        return "That promo code has expired."
    if promo.max_redemptions is not None and promo.redemptions >= promo.max_redemptions:
        return "That promo code has reached its redemption limit."
    if promo.value <= 0 or (promo.discount_type == PromoCode.DiscountType.PERCENT and promo.value > 100):
        return "That promo code is not configured correctly."
    return None

class IsAdminOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.method in permissions.SAFE_METHODS or bool(request.user and request.user.is_authenticated and (request.user.is_staff or OrganizerProfile.objects.filter(user=request.user).exists()))
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS or request.user.is_staff:
            return True
        return getattr(obj, "organizer_id", None) == request.user.id

class IsStaffOrReadOnly(permissions.BasePermission):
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
        qs = Event.objects.all()
        if self.request.user and self.request.user.is_staff:
            pass
        elif self.request.user and self.request.user.is_authenticated and OrganizerProfile.objects.filter(user=self.request.user).exists():
            qs = qs.filter(organizer=self.request.user)
        else:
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
        if self.request.user.is_staff:
            serializer.save()
        else:
            serializer.save(organizer=self.request.user)
    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    @extend_schema(request=EventBookingRequestSerializer, responses={201: BookingSerializer, 402: PaymentFailureSerializer})
    def book(self, request, pk=None):
        with transaction.atomic():
            event = Event.objects.select_for_update().filter(pk=pk).first()
            if not event or not event.is_published:
                return Response({"detail": "Event not found."}, status=status.HTTP_404_NOT_FOUND)
            hold = None
            hold_id = request.data.get("hold_id")
            if hold_id:
                hold = SeatHold.objects.select_for_update().filter(pk=hold_id, event=event, user=request.user, status=SeatHold.Status.ACTIVE, expires_at__gt=timezone.now()).first()
                if not hold:
                    return Response({"detail": "Your seat hold expired. Please choose your seats again."}, status=status.HTTP_409_CONFLICT)
                try:
                    requested_seats = int(request.data.get("seats", 1))
                except (TypeError, ValueError):
                    requested_seats = 0
                if requested_seats < 1 or requested_seats > hold.seats:
                    return Response({"detail": "Your seat hold does not cover that ticket quantity."}, status=status.HTTP_400_BAD_REQUEST)
                requested_type = request.data.get("ticket_type_id")
                if str(hold.ticket_type_id or "") != str(requested_type or ""):
                    return Response({"detail": "Your seat hold is for a different ticket type. Please hold those tickets again."}, status=status.HTTP_409_CONFLICT)
                event._booked_seats = max(0, event.booked_seats - hold.seats)
            ticket_type_id = request.data.get("ticket_type_id")
            ticket_type = None
            if ticket_type_id:
                ticket_type = EventTicketType.objects.select_for_update().filter(pk=ticket_type_id, event=event, is_active=True).first()
                if not ticket_type:
                    return Response({"detail": "Choose an active ticket type for this event."}, status=status.HTTP_400_BAD_REQUEST)
                if hold and hold.ticket_type_id == ticket_type.pk:
                    ticket_type._available_seats_for_booking = ticket_type.available_seats + hold.seats
            data = {"event_id": event.pk, "seats": request.data.get("seats", 1)}
            if ticket_type_id:
                data["ticket_type_id"] = ticket_type_id
            serializer = BookingSerializer(data=data, context={"request": request})
            serializer.is_valid(raise_exception=True)
            promo = None
            discount = Decimal("0.00")
            code = str(request.data.get("promo_code", "")).strip().upper()
            if code:
                promo = PromoCode.objects.select_for_update().filter(code=code).first()
                error = promo_error(promo, event, timezone.now())
                if error:
                    return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
                unit_price = ticket_type.price if ticket_type else event.price
                discount = promo_discount(promo, unit_price * serializer.validated_data["seats"])
            unit_price = ticket_type.price if ticket_type else event.price
            amount = max(Decimal("0.00"), unit_price * serializer.validated_data["seats"] - discount)
            payment_outcome = str(request.data.get("payment_outcome", "successful")).lower()
            if amount > 0 and payment_outcome not in ("successful", "failed"):
                return Response({"detail": "Choose simulated payment success or failure."}, status=status.HTTP_400_BAD_REQUEST)
            if amount == 0 and payment_outcome == "failed":
                return Response({"detail": "A free booking does not require payment simulation."}, status=status.HTTP_400_BAD_REQUEST)
            if amount > 0 and payment_outcome == "failed":
                payment = PaymentTransaction.objects.create(user=request.user, event=event, status=PaymentTransaction.Status.FAILED, amount=amount, seats=serializer.validated_data["seats"])
                if hold:
                    hold.status = SeatHold.Status.RELEASED
                    hold.save(update_fields=["status"])
                return Response({"detail": "Simulated payment failed. No booking was created.", "payment_status": payment.status, "payment_reference": payment.transaction_reference, "amount": payment.amount}, status=status.HTTP_402_PAYMENT_REQUIRED)
            booking = serializer.save()
            if promo:
                booking.promo_code_used = promo.code
                booking.discount_amount = discount
                booking.save(update_fields=["promo_code_used", "discount_amount"])
                promo.redemptions += 1
                promo.save(update_fields=["redemptions"])
            if amount > 0:
                payment = PaymentTransaction.objects.create(user=request.user, event=event, booking=booking, status=PaymentTransaction.Status.SUCCESSFUL, amount=amount, seats=booking.seats)
            if hold:
                hold.status = SeatHold.Status.CONSUMED
                hold.save(update_fields=["status"])
            booking_email(booking)
            return Response(BookingSerializer(booking, context={"request": request}).data, status=status.HTTP_201_CREATED)

class EventSeatHoldView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    @extend_schema(request=WaitlistJoinSerializer, responses=SeatHoldSerializer)
    def post(self, request, event_id):
        serializer = WaitlistJoinSerializer(data={"seats": request.data.get("seats", 1)})
        serializer.is_valid(raise_exception=True)
        seats = serializer.validated_data["seats"]
        ticket_type_id = request.data.get("ticket_type_id")
        now = timezone.now()
        with transaction.atomic():
            event = Event.objects.select_for_update().filter(pk=event_id, is_published=True, starts_at__gt=now).first()
            if not event:
                return Response({"detail": "Event not found or no longer open."}, status=status.HTTP_404_NOT_FOUND)
            ticket_type = None
            if ticket_type_id:
                ticket_type = EventTicketType.objects.select_for_update().filter(pk=ticket_type_id, event=event, is_active=True).first()
                if not ticket_type:
                    return Response({"detail": "Choose an active ticket type for this event."}, status=status.HTTP_400_BAD_REQUEST)
            expired = SeatHold.objects.filter(event=event, status=SeatHold.Status.ACTIVE, expires_at__lte=now).update(status=SeatHold.Status.EXPIRED)
            if expired:
                promote_waitlist(event.pk)
            hold = SeatHold.objects.filter(user=request.user, event=event, status=SeatHold.Status.ACTIVE, expires_at__gt=now).first()
            available_for_user = event.available_seats + (hold.seats if hold else 0)
            if available_for_user < seats:
                return Response({"detail": "Those seats are no longer available. Try another quantity or join the waitlist."}, status=status.HTTP_409_CONFLICT)
            if ticket_type:
                type_available = ticket_type.available_seats + (hold.seats if hold and hold.ticket_type_id == ticket_type.pk else 0)
                if type_available < seats:
                    return Response({"detail": "There are not enough tickets of this type available."}, status=status.HTTP_409_CONFLICT)
            if Booking.objects.filter(user=request.user, event=event, status=Booking.Status.CONFIRMED).exists():
                return Response({"detail": "You already have an active booking for this event."}, status=status.HTTP_400_BAD_REQUEST)
            expires_at = now + timedelta(minutes=10)
            if hold:
                hold.seats = seats
                hold.ticket_type = ticket_type
                hold.expires_at = expires_at
                hold.save(update_fields=["seats", "ticket_type", "expires_at"])
            else:
                hold = SeatHold.objects.create(user=request.user, event=event, ticket_type=ticket_type, seats=seats, expires_at=expires_at)
        return Response(SeatHoldSerializer(hold).data, status=status.HTTP_201_CREATED)

class PromoCodeValidateView(APIView):
    permission_classes = [permissions.AllowAny]
    @extend_schema(request=PromoCodeValidationSerializer, responses=PromoCodePreviewSerializer)
    def post(self, request, event_id):
        request_serializer = PromoCodeValidationSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)
        data = request_serializer.validated_data
        event = get_object_or_404(Event, pk=event_id, is_published=True)
        code = data["code"].strip().upper()
        ticket_type = None
        if data.get("ticket_type_id"):
            ticket_type = EventTicketType.objects.filter(pk=data["ticket_type_id"], event=event, is_active=True).first()
            if not ticket_type:
                return Response({"detail": "Choose an active ticket type for this event."}, status=status.HTTP_400_BAD_REQUEST)
        promo = PromoCode.objects.filter(code=code).first()
        error = promo_error(promo, event, timezone.now())
        if error:
            return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
        price = ticket_type.price if ticket_type else event.price
        subtotal = price * data["seats"]
        discount = promo_discount(promo, subtotal)
        return Response({"code": promo.code, "discount_amount": discount, "total_amount": subtotal - discount})

class EventCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = EventCategorySerializer
    permission_classes = [IsStaffOrReadOnly]
    queryset = EventCategory.objects.annotate(event_count=Count("events"))
    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({"detail": "This category is assigned to events. Reassign those events before deleting it."}, status=status.HTTP_400_BAD_REQUEST)

class EventReviewView(APIView):
    permission_classes = [permissions.AllowAny]
    @extend_schema(responses=EventReviewSerializer(many=True))
    def get(self, request, event_id):
        event = get_object_or_404(Event, pk=event_id)
        return Response(EventReviewSerializer(event.reviews.select_related("user"), many=True).data)
    @extend_schema(request=EventReviewSerializer, responses=EventReviewSerializer)
    def post(self, request, event_id):
        if not request.user.is_authenticated:
            return Response({"detail": "Sign in to leave a review."}, status=status.HTTP_401_UNAUTHORIZED)
        event = get_object_or_404(Event, pk=event_id)
        if event.ends_at > timezone.now():
            return Response({"detail": "Reviews open after the event ends."}, status=status.HTTP_400_BAD_REQUEST)
        if not Booking.objects.filter(user=request.user, event=event, status=Booking.Status.CONFIRMED).exists():
            return Response({"detail": "Only confirmed attendees can review this event."}, status=status.HTTP_403_FORBIDDEN)
        serializer = EventReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review, _ = EventReview.objects.update_or_create(user=request.user, event=event, defaults=serializer.validated_data)
        return Response(EventReviewSerializer(review).data, status=status.HTTP_201_CREATED)

class EventWaitlistView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    @extend_schema(request=WaitlistJoinSerializer, responses=EventWaitlistSerializer)
    def post(self, request, event_id):
        event = get_object_or_404(Event, pk=event_id, is_published=True)
        if event.starts_at <= timezone.now():
            return Response({"detail": "This event has already started."}, status=status.HTTP_400_BAD_REQUEST)
        serializer = WaitlistJoinSerializer(data={"seats": request.data.get("seats", 1)})
        serializer.is_valid(raise_exception=True)
        seats = serializer.validated_data["seats"]
        if Booking.objects.filter(user=request.user, event=event, status=Booking.Status.CONFIRMED).exists():
            return Response({"detail": "You already have an active booking for this event."}, status=status.HTTP_400_BAD_REQUEST)
        if event.available_seats >= seats:
            return Response({"detail": "Seats are available now. Book the event directly."}, status=status.HTTP_400_BAD_REQUEST)
        entry, created = EventWaitlist.objects.get_or_create(user=request.user, event=event, status=EventWaitlist.Status.WAITING, defaults={"seats": seats})
        if not created and entry.seats != seats:
            entry.seats = seats
            entry.save(update_fields=["seats"])
        return Response(EventWaitlistSerializer(entry).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

class MyWaitlistView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    @extend_schema(responses=EventWaitlistSerializer(many=True))
    def get(self, request):
        entries = EventWaitlist.objects.filter(user=request.user).select_related("event")
        return Response(EventWaitlistSerializer(entries, many=True).data)

class BookingCalendarView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    @extend_schema(responses={200: OpenApiTypes.BINARY})
    def get(self, request, booking_id):
        booking = get_object_or_404(Booking.objects.select_related("event", "user"), pk=booking_id)
        is_organizer = OrganizerProfile.objects.filter(user=request.user).exists() and booking.event.organizer_id == request.user.id
        if booking.user_id != request.user.id and not request.user.is_staff and not is_organizer:
            return Response({"detail": "You cannot download this booking."}, status=status.HTTP_403_FORBIDDEN)
        if booking.status != Booking.Status.CONFIRMED:
            return Response({"detail": "Only confirmed bookings can be added to a calendar."}, status=status.HTTP_400_BAD_REQUEST)
        event = booking.event
        def stamp(value): return value.astimezone(dt_timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        def escape(value): return str(value).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")
        content = "\r\n".join([
            "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Gather//Event Booking//EN", "BEGIN:VEVENT",
            f"UID:gather-booking-{booking.pk}@gather.local", f"DTSTAMP:{stamp(timezone.now())}",
            f"DTSTART:{stamp(event.starts_at)}", f"DTEND:{stamp(event.ends_at)}", f"SUMMARY:{escape(event.title)}",
            f"LOCATION:{escape(event.venue + ', ' + event.city)}", f"DESCRIPTION:{escape('Booking GTH-%06d · %s tickets' % (booking.pk, booking.seats))}",
            "END:VEVENT", "END:VCALENDAR", "",
        ])
        response = HttpResponse(content, content_type="text/calendar; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{event.slug}.ics"'
        return response

class BookingViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Booking.objects.all()
    serializer_class = BookingSerializer
    permission_classes = [permissions.IsAuthenticated]
    def get_queryset(self):
        qs = Booking.objects.select_related("event", "user")
        if self.request.user.is_staff and self.request.query_params.get("all") == "true":
            return qs
        if self.request.query_params.get("managed") == "true" and OrganizerProfile.objects.filter(user=self.request.user).exists():
            return qs.filter(event__organizer=self.request.user)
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
        if booking.checked_in_at:
            return Response({"detail": "A checked-in booking cannot be cancelled."}, status=status.HTTP_400_BAD_REQUEST)
        if booking.event.starts_at <= timezone.now():
            return Response({"detail": "Bookings cannot be cancelled after an event starts."}, status=status.HTTP_400_BAD_REQUEST)
        booking.status = Booking.Status.CANCELLED
        booking.cancelled_at = timezone.now()
        booking.refund_status = "requested" if booking.final_amount > 0 else "not_applicable"
        booking.save(update_fields=["status", "cancelled_at", "refund_status"])
        promote_waitlist(booking.event_id)
        return Response(BookingSerializer(booking, context={"request": request}).data)

class BookingCheckInView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(request=BookingCheckInSerializer, responses=BookingSerializer)
    def post(self, request):
        serializer = BookingCheckInSerializer(data={
            "booking_reference": str(request.data.get("booking_reference", "")).strip().upper(),
            "ticket_token": str(request.data.get("ticket_token", "")).strip(),
        })
        serializer.is_valid(raise_exception=True)
        reference = serializer.validated_data.get("booking_reference", "")
        if serializer.validated_data.get("ticket_token"):
            try:
                payload = signing.loads(serializer.validated_data["ticket_token"], salt="gather.ticket.v1")
                booking_id = int(payload["booking_id"])
                reference = f"GTH-{booking_id:06d}"
            except (signing.BadSignature, KeyError, TypeError, ValueError):
                TicketScan.objects.create(scanned_by=request.user, ticket_reference=serializer.validated_data["ticket_token"][:160], result=TicketScan.Result.INVALID, details="Ticket signature is invalid.")
                return Response({"detail": "That QR ticket is not valid."}, status=status.HTTP_400_BAD_REQUEST)
        else:
            if not reference.startswith("GTH-") or not reference[4:].isdigit():
                TicketScan.objects.create(scanned_by=request.user, ticket_reference=reference[:160], result=TicketScan.Result.INVALID, details="Booking reference format is invalid.")
                return Response({"detail": "Enter a valid ticket code, such as GTH-000123."}, status=status.HTTP_400_BAD_REQUEST)
            booking_id = int(reference[4:])
        with transaction.atomic():
            booking = Booking.objects.select_for_update().select_related("event", "user").filter(pk=booking_id).first()
            if not booking or f"GTH-{booking.pk:06d}" != reference:
                TicketScan.objects.create(scanned_by=request.user, ticket_reference=reference[:160], result=TicketScan.Result.INVALID, details="No matching booking was found.")
                return Response({"detail": "No booking matches that ticket code."}, status=status.HTTP_404_NOT_FOUND)
            if booking.status != Booking.Status.CONFIRMED:
                TicketScan.objects.create(booking=booking, scanned_by=request.user, ticket_reference=reference, result=TicketScan.Result.CANCELLED, details="The booking is cancelled.")
                return Response({"detail": "This booking was cancelled and cannot be checked in."}, status=status.HTTP_400_BAD_REQUEST)
            if booking.checked_in_at:
                TicketScan.objects.create(booking=booking, scanned_by=request.user, ticket_reference=reference, result=TicketScan.Result.ALREADY_USED, details="This booking was already checked in.")
                return Response({"detail": f"This ticket was already checked in at {booking.checked_in_at.isoformat()}.", "booking": BookingSerializer(booking).data}, status=status.HTTP_409_CONFLICT)
            booking.checked_in_at = timezone.now()
            booking.checked_in_by = request.user
            booking.save(update_fields=["checked_in_at", "checked_in_by"])
            TicketScan.objects.create(booking=booking, scanned_by=request.user, ticket_reference=reference, result=TicketScan.Result.CHECKED_IN, details=f"Checked in {booking.seats} ticket(s).")
        return Response(BookingSerializer(booking, context={"request": request}).data)

class AdminScanHistoryView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(responses=TicketScanSerializer(many=True))
    def get(self, request):
        scans = TicketScan.objects.select_related("booking", "scanned_by")[:50]
        return Response(TicketScanSerializer(scans, many=True).data)

class AdminStatsView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(responses=AdminStatsSerializer)
    def get(self, request):
        events = Event.objects.all()
        bookings = Booking.objects.all()
        confirmed = bookings.filter(status=Booking.Status.CONFIRMED)
        seats = confirmed.aggregate(total=Sum("seats"))["total"] or 0
        checked_in = confirmed.filter(checked_in_at__isnull=False)
        checked_in_seats = checked_in.aggregate(total=Sum("seats"))["total"] or 0
        event_rows = events.annotate(
            booking_count=Count("bookings"),
            confirmed_booking_count=Count("bookings", filter=Q(bookings__status=Booking.Status.CONFIRMED)),
            seats_reserved=Coalesce(Sum("bookings__seats", filter=Q(bookings__status=Booking.Status.CONFIRMED)), Value(0), output_field=IntegerField()),
            checked_in_bookings=Count("bookings", filter=Q(bookings__checked_in_at__isnull=False)),
            tickets_checked_in=Coalesce(Sum("bookings__seats", filter=Q(bookings__checked_in_at__isnull=False)), Value(0), output_field=IntegerField()),
        ).values("id", "title", "category", "capacity", "booking_count", "confirmed_booking_count", "seats_reserved", "checked_in_bookings", "tickets_checked_in")
        return Response({
            "total_users": get_user_model().objects.count(),
            "total_events": events.count(), "upcoming_events": events.filter(starts_at__gte=timezone.now(), is_published=True).count(),
            "total_bookings": bookings.count(), "confirmed_bookings": confirmed.count(),
            "cancelled_bookings": bookings.filter(status=Booking.Status.CANCELLED).count(), "tickets_reserved": seats,
            "checked_in_bookings": checked_in.count(), "tickets_checked_in": checked_in_seats,
            "gross_booking_value": sum((b.final_amount for b in confirmed.select_related("event")), start=0),
            "by_category": list(events.values("category").annotate(count=Count("id")).order_by("category")),
            "by_event": list(event_rows.order_by("title")),
        })

class AdminUsersView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(parameters=[OpenApiParameter("search", OpenApiTypes.STR, description="Search username, name, or email.")], responses=AdminUserSerializer(many=True))
    def get(self, request):
        users = get_user_model().objects.order_by("-date_joined")
        search = request.query_params.get("search")
        if search:
            users = users.filter(Q(username__icontains=search) | Q(email__icontains=search) | Q(first_name__icontains=search) | Q(last_name__icontains=search))
        return Response(AdminUserSerializer(users[:200], many=True).data)

class AdminUserOrganizerView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(request=OrganizerAccessSerializer, responses=UserSerializer)
    def post(self, request, user_id):
        serializer = OrganizerAccessSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = get_object_or_404(get_user_model(), pk=user_id)
        if user.pk == request.user.pk:
            return Response({"detail": "Admin accounts do not need organizer access."}, status=status.HTTP_400_BAD_REQUEST)
        if serializer.validated_data["is_organizer"]:
            OrganizerProfile.objects.get_or_create(user=user)
        else:
            OrganizerProfile.objects.filter(user=user).delete()
        return Response(UserSerializer(user).data)

class AdminBookingRefundView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(request=RefundStatusSerializer, responses=BookingSerializer)
    def post(self, request, booking_id):
        serializer = RefundStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = get_object_or_404(Booking.objects.select_related("event"), pk=booking_id)
        new_status = serializer.validated_data["refund_status"]
        if booking.status != Booking.Status.CANCELLED or booking.final_amount <= 0:
            return Response({"detail": "Only cancelled paid bookings can be tracked for a refund."}, status=status.HTTP_400_BAD_REQUEST)
        booking.refund_status = new_status
        booking.refunded_at = timezone.now() if new_status == "refunded" else None
        booking.save(update_fields=["refund_status", "refunded_at"])
        return Response(BookingSerializer(booking, context={"request": request}).data)

class AdminBookingsCsvView(APIView):
    permission_classes = [permissions.IsAdminUser]
    @extend_schema(responses={200: OpenApiTypes.BINARY})
    def get(self, request):
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="gather-bookings.csv"'
        writer = csv.writer(response)
        writer.writerow(["Reference", "Username", "Email", "Event", "Event date", "Tickets", "Total", "Status", "Refund status", "Checked in at", "Booked at"])
        bookings = Booking.objects.select_related("user", "event").order_by("-booked_at")
        for booking in bookings:
            writer.writerow([f"GTH-{booking.pk:06d}", booking.user.username, booking.user.email, booking.event.title, booking.event.starts_at.isoformat(), booking.seats, booking.final_amount, booking.status, booking.refund_status, booking.checked_in_at.isoformat() if booking.checked_in_at else "", booking.booked_at.isoformat()])
        return response

class ContactMessageView(CreateAPIView):
    queryset = ContactMessage.objects.all()
    serializer_class = ContactMessageSerializer
    permission_classes = [permissions.AllowAny]
