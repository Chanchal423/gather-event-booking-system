from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Booking, Event, EventTicketType, PaymentTransaction, PromoCode


class EventBookingApiTests(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user(username="member", email="member@example.com", password="A-good-password-73")
        self.admin = User.objects.create_user(username="manager", email="manager@example.com", password="A-good-password-73", is_staff=True)
        start = timezone.now() + timedelta(days=12)
        self.event = Event.objects.create(
            title="Community Night", description="A neighborhood event.", category="Community",
            venue="Garden Hall", city="Mumbai", starts_at=start, ends_at=start + timedelta(hours=3),
            capacity=3, price=Decimal("125.00"), is_published=True,
        )

    def test_event_search_category_and_date_filters(self):
        self.client.force_authenticate(self.user)
        response = self.client.get("/api/events/", {"search": "Garden", "category": "Community", "date_from": self.event.starts_at.date().isoformat(), "date_to": self.event.starts_at.date().isoformat()})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["id"] for row in response.data], [self.event.id])
        invalid = self.client.get("/api/events/", {"date_from": "next-week"})
        self.assertEqual(invalid.status_code, 400)
        categories = self.client.get("/api/categories/")
        self.assertEqual(categories.status_code, 200)
        self.assertIn("Community", [row["name"] for row in categories.data])

    def test_public_registration_and_jwt_login(self):
        registered = self.client.post("/api/auth/register/", {"username": "new-member", "email": "new@example.com", "first_name": "New", "password": "Strong-password-91!"}, format="json")
        self.assertEqual(registered.status_code, 201)
        login = self.client.post("/api/auth/login/", {"username": "new-member", "password": "Strong-password-91!"}, format="json")
        self.assertEqual(login.status_code, 200)
        self.assertIn("access", login.data)

    def test_booking_calculates_price_and_observes_capacity(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(f"/api/events/{self.event.id}/book/", {"seats": 2}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["total_amount"], Decimal("250.00"))
        self.assertTrue(response.data["booking_reference"].startswith("GTH-"))
        self.event.refresh_from_db()
        self.assertEqual(self.event.available_seats, 1)
        second = self.client.post(f"/api/events/{self.event.id}/book/", {"seats": 2}, format="json")
        self.assertEqual(second.status_code, 400)

    def test_simulated_payment_failure_records_reference_without_booking(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(f"/api/events/{self.event.id}/book/", {"seats": 1, "payment_outcome": "failed"}, format="json")
        self.assertEqual(response.status_code, 402)
        self.assertEqual(response.data["payment_status"], "failed")
        self.assertTrue(response.data["payment_reference"].startswith("GTH-PAY-"))
        self.assertFalse(Booking.objects.filter(user=self.user, event=self.event).exists())
        self.assertEqual(PaymentTransaction.objects.get().status, PaymentTransaction.Status.FAILED)

    def test_ticket_type_and_promo_code_apply_to_simulated_payment(self):
        ticket = EventTicketType.objects.create(event=self.event, name="VIP", price=Decimal("200.00"), capacity=2)
        PromoCode.objects.create(code="GATHER20", event=self.event, discount_type=PromoCode.DiscountType.PERCENT, value=Decimal("20.00"))
        self.client.force_authenticate(self.user)
        preview = self.client.post(f"/api/events/{self.event.id}/promo/validate/", {"code": "gather20", "seats": 2, "ticket_type_id": ticket.id}, format="json")
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.data["discount_amount"], Decimal("80.00"))
        response = self.client.post(f"/api/events/{self.event.id}/book/", {"seats": 2, "ticket_type_id": ticket.id, "promo_code": "GATHER20", "payment_outcome": "successful"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["ticket_type_name"], "VIP")
        self.assertEqual(response.data["total_amount"], Decimal("320.00"))
        self.assertEqual(response.data["payment_status"], "successful")
        self.assertTrue(response.data["payment_reference"].startswith("GTH-PAY-"))

    def test_cancellation_releases_capacity_and_is_single_use(self):
        booking = Booking.objects.create(user=self.user, event=self.event, seats=2)
        self.client.force_authenticate(self.user)
        response = self.client.post(f"/api/bookings/{booking.id}/cancel/")
        self.assertEqual(response.status_code, 200)
        self.event.refresh_from_db()
        self.assertEqual(self.event.available_seats, 3)
        repeated = self.client.post(f"/api/bookings/{booking.id}/cancel/")
        self.assertEqual(repeated.status_code, 400)

    def test_users_only_see_their_bookings_and_admin_can_see_all(self):
        Booking.objects.create(user=self.user, event=self.event, seats=1)
        other = get_user_model().objects.create_user(username="another", password="A-good-password-73")
        Booking.objects.create(user=other, event=self.event, seats=1)
        self.client.force_authenticate(self.user)
        self.assertEqual(len(self.client.get("/api/bookings/").data), 1)
        self.client.force_authenticate(self.admin)
        self.assertEqual(len(self.client.get("/api/bookings/?all=true").data), 2)

    def test_admin_statistics_and_registered_users(self):
        Booking.objects.create(user=self.user, event=self.event, seats=2)
        self.client.force_authenticate(self.admin)
        stats = self.client.get("/api/admin/stats/")
        users = self.client.get("/api/admin/users/")
        self.assertEqual(stats.status_code, 200)
        self.assertEqual(stats.data["total_users"], 2)
        self.assertEqual(stats.data["confirmed_bookings"], 1)
        self.assertEqual(stats.data["by_event"][0]["seats_reserved"], 2)
        self.assertEqual(users.status_code, 200)
        self.assertEqual(len(users.data), 2)

    def test_admin_cannot_delete_category_in_use(self):
        self.client.force_authenticate(self.admin)
        response = self.client.delete(f"/api/categories/{self.event.category_ref_id}/")
        self.assertEqual(response.status_code, 400)

    def test_contact_message_is_saved(self):
        response = self.client.post("/api/contact/", {"name": "Sam", "email": "sam@example.com", "subject": "Hello", "message": "Please tell me about events."}, format="json")
        self.assertEqual(response.status_code, 201)

    def test_password_can_be_changed_only_with_current_password(self):
        self.client.force_authenticate(self.user)
        response = self.client.post("/api/auth/password/", {"current_password": "A-good-password-73", "new_password": "A-different-password-92"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("A-different-password-92"))

    def test_non_admin_cannot_create_events(self):
        self.client.force_authenticate(self.user)
        response = self.client.post("/api/events/", {"title": "Nope"}, format="json")
        self.assertEqual(response.status_code, 403)
