import httpx
from config import Config


class SupabaseRestClient:
    """
    Singleton HTTP client for Supabase PostgREST API.
    Lightweight & pure-Python so it runs both locally and on Cloudflare Python Workers.
    """
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            if not Config.SUPABASE_URL or not Config.SUPABASE_KEY:
                raise RuntimeError("SUPABASE_URL and SUPABASE_KEY must be configured in .env")
            cls._instance = super().__new__(cls)
            cls._instance.base_url = f"{Config.SUPABASE_URL}/rest/v1"

            headers = {
                "apikey": Config.SUPABASE_KEY,
                "Content-Type": "application/json",
            }
            if not Config.SUPABASE_KEY.startswith("sb_"):
                headers["Authorization"] = f"Bearer {Config.SUPABASE_KEY}"

            cls._instance.client = httpx.Client(
                base_url=cls._instance.base_url,
                headers=headers,
                timeout=15.0,
            )
        return cls._instance

    def select(self, table: str, params: list[tuple[str, str]] | None = None) -> list[dict]:
        resp = self.client.get(f"/{table}", params=params or [("select", "*")])
        resp.raise_for_status()
        return resp.json()

    def insert(self, table: str, payload: dict | list[dict]) -> list[dict]:
        resp = self.client.post(
            f"/{table}",
            json=payload,
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        return resp.json()

    def update(self, table: str, params: list[tuple[str, str]], payload: dict) -> list[dict]:
        resp = self.client.patch(
            f"/{table}",
            params=params,
            json=payload,
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        return resp.json()

    def delete(self, table: str, params: list[tuple[str, str]]) -> list[dict]:
        resp = self.client.delete(
            f"/{table}",
            params=params,
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        return resp.json()