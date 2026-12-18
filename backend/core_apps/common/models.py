from django.db import IntegrityError, models
from django.utils import timezone
import uuid
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.conf import settings
from django.utils.translation import gettext_lazy as _


class TimeStampedModel(models.Model):
    pkid = models.BigAutoField(primary_key=True, editable=False)
    id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        ordering = ["-created_at", "-updated_at"]


class ContentView(TimeStampedModel):
    content_type = models.ForeignKey(
        ContentType, verbose_name=_("Content type"), on_delete=models.CASCADE
    )
    object_id = models.PositiveIntegerField(_("Object ID"))
    content_object = GenericForeignKey("content_type", "object_id")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name=_("Content Views"),
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )

    viewer_ip = models.GenericIPAddressField(_("Viewer IP"), null=True, blank=True)

    last_viewed = models.DateTimeField()

    class Meta:
        verbose_name = _("Content View")
        verbose_name_plural = _("Content Views")
        unique_together = (
            "content_type",
            "object_id",
            "user",
            "viewer_ip",
        )

    def __str__(self):
        viewer = self.user.get_full_name if self.user else "Anonymous"
        return f"{self.content_type} viewed by {viewer} from ip {self.viewer_ip}"

    @classmethod
    def record_view(cls, content_object, user, viewer_ip) -> None:
        """
        Records a view of the given object. One row per (object, user, ip);
        repeat views only refresh `last_viewed`.
        """
        content_type = ContentType.objects.get_for_model(content_object)

        try:
            view, created = cls.objects.get_or_create(
                content_type=content_type,
                object_id=content_object.pkid,
                user=user,
                viewer_ip=viewer_ip,
                defaults={"last_viewed": timezone.now()},
            )
            if not created:
                view.last_viewed = timezone.now()
                view.save(update_fields=["last_viewed"])
        except IntegrityError:
            pass


from .content_models import PublicContentPage  # noqa: E402,F401
from .content_models import ReleaseNote  # noqa: E402,F401
from .content_models import ContentEditAudit  # noqa: E402,F401
from .paymob_models import PaymobCallbackEvent  # noqa: E402,F401
from .runtime_models import RuntimeIncident  # noqa: E402,F401


class AppVersionPolicy(TimeStampedModel):
    """The oldest app build allowed to talk to the API, per store platform.

    Edited in the admin. ``latest_version`` is informational: the app's store
    prompt (not this table) announces a newer release.
    """

    class Platform(models.TextChoices):
        ANDROID = "android", _("Android")
        IOS = "ios", _("iOS")

    platform = models.CharField(
        _("Platform"), max_length=10, choices=Platform.choices, unique=True
    )
    min_version = models.CharField(
        _("Minimum version"),
        max_length=20,
        blank=True,
        help_text=_("Builds older than this must update. Blank allows every build."),
    )
    latest_version = models.CharField(_("Latest version"), max_length=20, blank=True)
    store_url = models.URLField(_("Store URL"), blank=True)

    class Meta:
        verbose_name = _("App version policy")
        verbose_name_plural = _("App version policies")

    def __str__(self):
        return f"{self.platform}: minimum {self.min_version or 'none'}"
