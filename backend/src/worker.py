import os
from workers import WorkerEntrypoint, wsgi

_flask_app = None

ENV_KEYS = (
    "SUPABASE_URL",
    "SUPABASE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_STORAGE_BUCKET",
    "SECRET_KEY",
    "DATA_SOURCE",
    "LOW_STOCK_THRESHOLD",
    "TAX_RATE",
    "FLAT_SHIPPING_RATE",
    "FREE_SHIPPING_THRESHOLD",
)


def _sync_env(cf_env):
    for key in ENV_KEYS:
        val = getattr(cf_env, key, None)
        if val is not None:
            os.environ[key] = str(val)


class Default(WorkerEntrypoint):
    async def fetch(self, request):
        global _flask_app
        _sync_env(self.env)
        if _flask_app is None:
            from app import app as flask_app
            _flask_app = flask_app
        return await wsgi.fetch(_flask_app, request, self.env)