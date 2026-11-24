"""Loopback native payment and signing fixtures with synthetic assurance."""

from os import environ

from .connected_acceptance import *  # noqa: F403,F401

SUKOON_MVP = False
DEBUG = True
RENTAL_CHECKOUT_ENABLED = True
SIGNWELL_TEST_ENABLED = False
PAYMOB_TEST_CHECKOUT_ENABLED = False
PAYMOB_INVOICE_CHECKOUT_ENABLED = False
PAYMOB_PAYOUTS_ENABLED = False
PAYMOB_REFUNDS_ENABLED = False
COMMERCE_SUBSCRIPTION_SANDBOX_ENABLED = False
SECURITY_ASSURANCE_PROVIDER = (
    "core_apps.features.management.commands.prepare_rental_device_qa.DeviceQaAssurance"
)
DEVICE_QA_ASSERTION = environ["SOKOUN_DEVICE_QA_ASSERTION"]
