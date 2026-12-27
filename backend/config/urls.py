from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from events.views import AdminStatsView, AdminUsersView, BookingViewSet, ChangePasswordView, ContactMessageView, EventCategoryViewSet, EventViewSet, MeView, RegisterView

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
    path("api/contact/", ContactMessageView.as_view(), name="contact-message"),
    path("api/schema/", SpectacularAPIView.as_view(), name="openapi-schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="openapi-schema"), name="swagger-ui"),
    path("api/", include(router.urls)),
]
