import os
from pathlib import Path

try:
    from dotenv import load_dotenv
    # Loads backend/.env when running locally
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except ImportError:
    pass


def _get_setting(key: str, default: str = "") -> str:
    # Works on Cloudflare Python Workers (workers.env) and locally (os.getenv)
    try:
        from workers import env
        val = getattr(env, key, None)
        if val is not None:
            return str(val)
    except ImportError:
        pass
    return os.getenv(key, default)


class Config:
    SUPABASE_URL = _get_setting("SUPABASE_URL").rstrip("/")
    SUPABASE_KEY = _get_setting("SUPABASE_KEY")
    SECRET_KEY = _get_setting("SECRET_KEY", "dev-secret-change-me")
    DATA_SOURCE = _get_setting("DATA_SOURCE", "supabase")
    JWT_EXPIRATION_HOURS = int(_get_setting("JWT_EXPIRATION_HOURS", "24"))
    LOW_STOCK_THRESHOLD = int(_get_setting("LOW_STOCK_THRESHOLD", "5"))
    TAX_RATE = float(_get_setting("TAX_RATE", "0.13"))
    FLAT_SHIPPING_RATE = float(_get_setting("FLAT_SHIPPING_RATE", "10.00"))
    FREE_SHIPPING_THRESHOLD = float(_get_setting("FREE_SHIPPING_THRESHOLD", "100.00"))