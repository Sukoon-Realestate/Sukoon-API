"""Replace the QA fixture's visible property type with an Office type.

The owner/tenant QA setup created ``cycle-qa-apartment`` ("QA apartment") as an
active type, so it appeared in the app's property type pickers. It is hidden
here (its QA listings keep it) and an active Office type takes its place in the
catalog order.
"""

from django.db import migrations
from django.db.models import Max

QA_SLUG = "cycle-qa-apartment"
OFFICE_SLUG = "office"


def add_office_hide_qa(apps, schema_editor):
    PropertyType = apps.get_model("properties", "PropertyType")
    qa = PropertyType.objects.filter(slug=QA_SLUG).first()
    if qa is not None and qa.is_active:
        qa.is_active = False
        qa.revision += 1
        qa.save(update_fields=["is_active", "revision", "updated_at"])

    office = PropertyType.objects.filter(slug=OFFICE_SLUG).first()
    if office is None:
        sort_order = (
            qa.sort_order
            if qa is not None
            else (PropertyType.objects.aggregate(value=Max("sort_order"))["value"] or 0)
            + 1
        )
        name = "Office"
        if PropertyType.objects.filter(name=name).exists():
            name = "مكتب"
        PropertyType.objects.create(
            slug=OFFICE_SLUG,
            name=name,
            name_ar="مكتب",
            name_en="Office",
            sort_order=sort_order,
            is_active=True,
        )
        return
    changed = []
    if not office.is_active:
        office.is_active = True
        changed.append("is_active")
    if not office.name_ar:
        office.name_ar = "مكتب"
        changed.append("name_ar")
    if not office.name_en:
        office.name_en = "Office"
        changed.append("name_en")
    if changed:
        office.revision += 1
        office.save(update_fields=[*changed, "revision", "updated_at"])


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0048_property_district_pending_review"),
    ]

    operations = [
        migrations.RunPython(add_office_hide_qa, migrations.RunPython.noop),
    ]
