"""Reviewed assistant reply."""

from ..services.planning import money, offer_money
from .assistant_grounding import has_criteria


def _summary(arabic, understood, filters, previous):
    if understood:
        return "طبقت طلبك على البحث." if arabic else "I applied your request to the search."
    if previous:
        return (
            "ما لقيتش في رسالتك حاجة أغير بيها البحث."
            if arabic
            else "I couldn't find anything in that message to change the search."
        )
    return (
        "ما قدرتش أفهم المكان أو نوع السكن. اكتب المنطقة ونوع السكن، مثلًا: شقة في ستانلي."
        if arabic
        else "I couldn't tell the area or kind of place. Try naming both, for example: an apartment in Smouha."
    )


def assistant_reply(
    matches,
    context,
    filters,
    unresolved,
    extracted,
    language,
    understood=(),
    not_understood=(),
):
    ids = [str(prop.id) for prop, _ in matches]
    arabic = language == "ar"
    actions = [
        {"kind": "search", "title": "مراجعة البحث" if arabic else "Review search"}
    ]
    for prop, offers in matches:
        actions.append(
            {
                "kind": "property",
                "title": prop.title,
                "property_id": str(prop.id),
                "offer_id": (
                    context.get("offer_id", "")
                    if context.get("property_id") == str(prop.id)
                    and any(x["offer_id"] == context.get("offer_id") for x in offers)
                    else ""
                ),
            }
        )
    if len(ids) >= 2:
        actions.append(
            {
                "kind": "compare",
                "title": "مقارنة العقارات" if arabic else "Compare properties",
                "property_ids": ids,
            }
        )
    costs = []
    selected = next(
        (
            (prop, offer)
            for prop, offers in matches
            for offer in offers
            if str(prop.id) == context.get("property_id")
            and offer["offer_id"] == context.get("offer_id")
        ),
        None,
    )
    if selected:
        prop, selected_offer = selected
        if extracted and extracted["questions"]:
            actions.append(
                {
                    "kind": "messageDraft",
                    "title": (
                        "Review questions for the owner"
                        if language == "en"
                        else "مراجعة الأسئلة للمالك"
                    ),
                    "property_id": str(prop.id),
                    "offer_id": selected_offer["offer_id"],
                }
            )
        rent, deposit = offer_money(selected_offer)
        costs = [
            {
                "label": prop.title,
                "kind": "recurring",
                "period": selected_offer["terms"]["price_period"],
                "money": money(rent),
            },
            {
                "label": "التأمين" if arabic else "Deposit",
                "kind": "deposit",
                "period": "",
                "money": money(deposit),
            },
        ]
    reply = {
        "text": _summary(
            arabic, understood, filters, has_criteria(context.get("filters", {}))
        ),
        "filters": filters,
        "understood": list(understood),
        "not_understood": list(not_understood),
        "unresolved_requirements": list(unresolved),
        "grounded_property_ids": ids,
        "actions": actions,
        "costs": costs,
        "provider": "gemini" if extracted is not None else "catalog_rules",
        "questions": extracted["questions"] if extracted else [],
        "grounded_offers": [
            {
                "property_id": str(prop.id),
                "offer_id": offer["offer_id"],
                "offer_revision": offer["offer_revision"],
                "terms": offer["terms"],
            }
            for prop, offers in matches
            for offer in offers
        ],
        "retain_history": False,
    }
    return reply
