"""Reviewed assistant grounding."""

from itertools import islice
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError
from ..services.planning import public_properties
from ..services.rental_phase2 import RentalConflict
from ..services.tenancy_invitations import resolve_offer_snapshot
from .catalog_matches import catalog_matches
from .assistant_understanding import understand


LOCATION_KEYS = ("city", "city_name", "district_ids", "district", "governorate")


def assistant_filters(text, language, context, extracted):
    """Patch the reviewed search with what this message asks for.

    Returns (filters, unresolved, understood chips, words not understood).
    """
    base = dict(context.get("filters", {}))
    patch, chips, leftover, unresolved = understand(text, language)
    if extracted is not None:
        # A model response may add criteria the rules did not catch; it never
        # removes what the tenant's own words clearly said.
        patch = {
            **{k: v for k, v in extracted["filters"].items() if v not in ("", None, [])},
            **patch,
        }
        unresolved = unresolved + extracted["unresolved_requirements"]
        leftover = []
    if any(key in patch for key in LOCATION_KEYS):
        for key in LOCATION_KEYS:
            base.pop(key, None)
    if patch.get("price_max") and not patch.get("price_min"):
        base.pop("price_min", None)
    return {**base, **patch}, unresolved, chips, leftover


SEARCH_KEYS = {"ordering", "page", "page_size"}


def has_criteria(filters):
    return any(
        value not in ("", None, [], {}) for key, value in filters.items()
        if key not in SEARCH_KEYS
    )


def assistant_matches(filters, selected_properties, context, comparison_ids):
    matches = (
        list(islice(catalog_matches(filters), 3)) if has_criteria(filters) else []
    )
    if selected_properties:
        selected_matches = []
        for selected_prop in selected_properties:
            prop = get_object_or_404(public_properties(), pk=selected_prop.pk)
            offers = []
            for raw in (prop.rental_inventory or {}).get("offers", []):
                if raw.get("archived") or raw.get("availability") != "available":
                    continue
                if context.get("offer_id") and raw.get("id") != context["offer_id"]:
                    continue
                try:
                    _, snapshot = resolve_offer_snapshot(
                        prop, raw["id"], raw["revision"]
                    )
                except (ValidationError, RentalConflict):
                    continue
                offers.append(snapshot)
            if context.get("offer_id") and not offers:
                raise RentalConflict(
                    "The selected offer changed or is unavailable.",
                    code="offer_unavailable",
                )
            selected_matches.append((prop, offers))
        matches = (
            selected_matches
            if comparison_ids
            else (
                selected_matches
                + [(p, o) for p, o in matches if p.pk != selected_properties[0].pk][:2]
            )
        )
    return matches
