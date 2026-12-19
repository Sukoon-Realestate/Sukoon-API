from os import path, getenv
from dotenv import load_dotenv

from .base import *  # noqa

from .base import BASE_DIR, REDIS_CLIENT_OPTIONS, REDIS_URL

local_env_file = path.join(BASE_DIR, ".envs", ".env.local")

if getenv("DOTENV_DISABLED", "").lower() not in {"1", "true", "yes"} and path.isfile(local_env_file):
    load_dotenv(local_env_file)

DEBUG = getenv("DEBUG", "False") == "True"

SECRET_KEY = getenv("SECRET_KEY")

ADMIN_URL = getenv("DJANGO_ADMIN_URL", "admin/")

# OTPs, resend limits and API throttles must survive routing to another worker.
# Reuse the deployed Redis service; test settings keep their isolated cache.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": getenv("CACHE_URL", REDIS_URL),
        "KEY_PREFIX": "sukoon-cache",
        "OPTIONS": {
            **REDIS_CLIENT_OPTIONS,
            "socket_connect_timeout": 3,
            "socket_timeout": 3,
        },
    }
}

EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"

EMAIL_HOST = getenv("EMAIL_HOST")

_email_port = getenv("EMAIL_PORT")
EMAIL_PORT = int(_email_port) if _email_port else 587

EMAIL_HOST_USER = getenv("EMAIL_HOST_USER")
EMAIL_HOST_PASSWORD = getenv("EMAIL_HOST_PASSWORD")
EMAIL_USE_TLS = getenv("EMAIL_USE_TLS", "True") == "True"
EMAIL_USE_SSL = getenv("EMAIL_USE_SSL", "False") == "True"

_email_timeout = getenv("EMAIL_TIMEOUT")
EMAIL_TIMEOUT = int(_email_timeout) if _email_timeout else 10

DEFAULT_FROM_EMAIL = getenv("DEFAULT_FROM_EMAIL")

DOMAIN = getenv("DOMAIN")

ALLOWED_HOSTS = getenv("ALLOWED_HOSTS", "*").split(",")

ADMINS = [
    ("Zeyad Mohammed Salama", "zeyadslama23@gmail.com"),
]
