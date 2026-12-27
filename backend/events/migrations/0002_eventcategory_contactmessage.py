import django.db.models.deletion
from django.db import migrations, models
from django.utils.text import slugify


def backfill_categories(apps, schema_editor):
    Event = apps.get_model("events", "Event")
    EventCategory = apps.get_model("events", "EventCategory")
    db = schema_editor.connection.alias
    for event in Event.objects.using(db).all().iterator():
        name = (event.category or "Community").strip() or "Community"
        base = slugify(name) or "category"
        slug = base
        suffix = 2
        while EventCategory.objects.using(db).filter(slug=slug).exclude(name=name).exists():
            slug = f"{base}-{suffix}"
            suffix += 1
        category, _ = EventCategory.objects.using(db).get_or_create(name=name, defaults={"slug": slug})
        Event.objects.using(db).filter(pk=event.pk).update(category_ref_id=category.pk)


class Migration(migrations.Migration):
    dependencies = [("events", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="EventCategory",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=80, unique=True)),
                ("slug", models.SlugField(blank=True, max_length=100, unique=True)),
                ("description", models.CharField(blank=True, max_length=240)),
            ],
            options={"verbose_name_plural": "event categories", "ordering": ["name"]},
        ),
        migrations.CreateModel(
            name="ContactMessage",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=120)),
                ("email", models.EmailField(max_length=254)),
                ("subject", models.CharField(max_length=180)),
                ("message", models.TextField(max_length=4000)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("is_resolved", models.BooleanField(default=False)),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.AddField(
            model_name="event",
            name="category_ref",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="events", to="events.eventcategory"),
        ),
        migrations.RunPython(backfill_categories, migrations.RunPython.noop),
    ]
