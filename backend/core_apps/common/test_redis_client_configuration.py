from channels_redis.core import RedisChannelLayer
from redis.asyncio import ConnectionPool

from config.settings import base


def test_channel_redis_options_keep_blocking_receives_and_probe_idle_connections():
    options = base.REDIS_CLIENT_OPTIONS
    pool = ConnectionPool.from_url("redis://localhost:6379/0", **options)
    connection = pool.make_connection()

    assert connection.socket_keepalive is True
    assert connection.health_check_interval == 30
    assert connection.socket_connect_timeout == 5
    assert connection.socket_timeout > RedisChannelLayer.brpop_timeout


def test_celery_redis_clients_probe_idle_connections():
    assert base.CELERY_BROKER_TRANSPORT_OPTIONS["socket_keepalive"] is True
    assert base.CELERY_BROKER_TRANSPORT_OPTIONS["health_check_interval"] == 30
    assert base.CELERY_REDIS_SOCKET_KEEPALIVE is True
    assert base.CELERY_REDIS_BACKEND_HEALTH_CHECK_INTERVAL == 30
