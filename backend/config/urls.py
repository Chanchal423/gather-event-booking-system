from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from events.views import AdminBookingRefundView, AdminBookingsCsvView, AdminScanHistoryView, AdminStatsView, AdminUserOrganizerView, AdminUsersView, BookingCalendarView, BookingCheckInView, BookingViewSet, ChangePasswordView, ContactMessageView, EventCategoryViewSet, EventReviewView, EventSeatHoldView, EventViewSet, EventWaitlistView, MeView, MyWaitlistView, PromoCodeValidateView, RegisterView

router = DefaultRouter()
router.register("events", EventViewSet, basename="event")
router.register("categories", EventCategoryViewSet, basename="category")
router.register("bookings", BookingViewSet, basename="booking")

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/register/", RegisterView.as_view(), name="register"),
    path("api/auth/login/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/auth/me/", MeView.as_view(), name="me"),
    path("api/auth/password/", ChangePasswordView.as_view(), name="change-password"),
    path("api/admin/stats/", AdminStatsView.as_view(), name="admin-stats"),
    path("api/admin/users/", AdminUsersView.as_view(), name="admin-users"),
    path("api/admin/check-in/", BookingCheckInView.as_view(), name="admin-check-in"),
    path("api/admin/scans/", AdminScanHistoryView.as_view(), name="admin-scan-history"),
    path("api/admin/bookings.csv", AdminBookingsCsvView.as_view(), name="admin-bookings-csv"),
    path("api/admin/users/<int:user_id>/organizer/", AdminUserOrganizerView.as_view(), name="admin-user-organizer"),
    path("api/admin/bookings/<int:booking_id>/refund/", AdminBookingRefundView.as_view(), name="admin-booking-refund"),
    path("api/events/<int:event_id>/reviews/", EventReviewView.as_view(), name="event-reviews"),
    path("api/events/<int:event_id>/waitlist/", EventWaitlistView.as_view(), name="event-waitlist"),
    path("api/events/<int:event_id>/hold/", EventSeatHoldView.as_view(), name="event-seat-hold"),
    path("api/events/<int:event_id>/promo/validate/", PromoCodeValidateView.as_view(), name="event-promo-validate"),
    path("api/waitlist/", MyWaitlistView.as_view(), name="my-waitlist"),
    path("api/bookings/<int:booking_id>/calendar.ics", BookingCalendarView.as_view(), name="booking-calendar"),
    path("api/contact/", ContactMessageView.as_view(), name="contact-message"),
    path("api/schema/", SpectacularAPIView.as_view(), name="openapi-schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="openapi-schema"), name="swagger-ui"),
    path("api/", include(router.urls)),
]
