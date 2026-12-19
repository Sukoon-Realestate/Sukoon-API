"""Pricing shown to administrators reviewing rental listings."""

from decimal import Decimal, InvalidOperation


def rental_offer_prices(prop):
    offers = (prop.rental_inventory or {}).get("offers", [])
    result = []
    for offer in offers:
        if offer.get("archived"):
            continue
        terms = offer.get("terms") or {}
        try:
            price = Decimal(str(terms.get("price")))
            if not price.is_finite():
                continue
        except (InvalidOperation, TypeError, ValueError):
            continue
        result.append({
            "name": offer.get("name") or "وحدة إيجار",
            "price": f"{price:,.2f}".rstrip("0").rstrip(".") + " ج.م",
            "price_period": terms.get("price_period") or "",
        })
    return result


def admin_list_price(prop):
    offers = rental_offer_prices(prop)
    if offers:
        periods = {"monthly": "شهرياً", "weekly": "أسبوعياً", "daily": "يومياً", "yearly": "سنوياً"}
        return "، ".join(
            f'{offer["name"]}: {offer["price"]} {periods.get(offer["price_period"], offer["price_period"])}'.strip()
            for offer in offers
        )
    if prop.rental_inventory:
        return "السعر غير متاح"
    return f"{int(prop.price):,} ج.م" if prop.price else "0 ج.م"
