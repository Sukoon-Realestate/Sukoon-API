"""The in-process worker is the only scheduler when the general worker is off."""

from unittest.mock import patch

import pytest
from django.core.management import call_command

from core_apps.chat.models import ChatEvent
from core_apps.chat.services.group_outbox import _notify
from core_apps.chat.services.group_send import send_group_message
from core_apps.notifications.models import DeviceToken, PushDelivery
from .conftest import message_request
from .test_direct_media import direct_chat  # noqa: F401

pytestmark = pytest.mark.django_db
SEND = "core_apps.notifications.services.fcm_service.FCMService.send_push_to_device"


@pytest.mark.django_db(transaction=True)
def test_worker_sends_a_direct_message_push_with_its_type(direct_chat):
    conversation, owner, peer = direct_chat
    DeviceToken.objects.create(user=peer, token="synthetic-worker-direct-device")
    send_group_message(conversation, owner, message_request("hello"))
    with patch(SEND, return_value=True) as provider:
        call_command("run_chat_policy_worker", "--once")
    provider.assert_called_once()
    data = provider.call_args.kwargs["data"]
    assert data["notification_type"] == "new_message"
    assert data["conversation_id"] == str(conversation.id)
    assert PushDelivery.objects.get().accepted_at is not None


def test_worker_queues_and_sends_a_notice_without_an_immediate_attempt(chat_group):
    _, chat, owner, peer = chat_group
    DeviceToken.objects.create(
        user=peer, token="synthetic-worker-group-device", device_type="android"
    )
    message = send_group_message(chat, owner, message_request())
    _notify(ChatEvent.objects.get(message=message, kind="message.new"), peer)
    assert not PushDelivery.objects.exists()
    with patch(SEND, return_value=True) as provider:
        call_command("run_chat_policy_worker", "--once")
    provider.assert_called_once()
    assert provider.call_args.kwargs["data"]["message_id"] == str(message.id)


def test_push_failure_does_not_stop_the_worker(direct_chat):
    with patch(
        "core_apps.notifications.services.push_delivery.dispatch",
        side_effect=RuntimeError("synthetic"),
    ):
        call_command("run_chat_policy_worker", "--once")
