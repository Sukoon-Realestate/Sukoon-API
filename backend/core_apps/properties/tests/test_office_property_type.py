"""The QA fixture type leaves the pickers and Office takes its place."""

from importlib import import_module

import pytest
from django.apps import apps

from core_apps.properties.catalog_labels import property_type_label
from core_apps.properties.models import PropertyType
from core_apps.properties.services.property_operations.property_catalog import (
    PropertyCatalogMixin,
)

migration = import_module("core_apps.properties.migrations.0049_office_property_type")


def _picker_values(language="ar"):
    return [
        item["value"]
        for item in PropertyCatalogMixin.get_filter_options(language)["property_types"]
    ]


@pytest.mark.django_db
def test_qa_type_is_hidden_and_office_takes_its_place():
    PropertyType.objects.filter(slug=migration.OFFICE_SLUG).delete()
    PropertyType.objects.get_or_create(slug="apartment", defaults={"name": "Apartment"})
    qa = PropertyType.objects.create(
        slug=migration.QA_SLUG, name="QA apartment", sort_order=4
    )

    migration.add_office_hide_qa(apps, None)

    qa.refresh_from_db()
    office = PropertyType.objects.get(slug=migration.OFFICE_SLUG)
    assert qa.is_active is False
    assert office.is_active is True
    assert office.sort_order == 4
    assert property_type_label(office, "ar") == "مكتب"
    assert property_type_label(office, "en") == "Office"
    values = _picker_values()
    assert migration.QA_SLUG not in values
    assert migration.OFFICE_SLUG in values


@pytest.mark.django_db
def test_existing_office_is_kept_and_rerun_changes_nothing():
    PropertyType.objects.filter(slug=migration.OFFICE_SLUG).delete()
    office = PropertyType.objects.create(
        slug=migration.OFFICE_SLUG,
        name="Office space",
        name_en="Office space",
        is_active=False,
    )

    migration.add_office_hide_qa(apps, None)
    migration.add_office_hide_qa(apps, None)

    office.refresh_from_db()
    assert office.is_active is True
    assert office.name_en == "Office space"
    assert office.name_ar == "مكتب"
    assert PropertyType.objects.filter(slug=migration.OFFICE_SLUG).count() == 1
