import httpx
from config import Config

try:
    from pyodide.ffi import run_sync
    from pyodide.http import pyfetch
    IN_CLOUDFLARE_WORKER = True
except ImportError:
    IN_CLOUDFLARE_WORKER = False


class WorkersFetchTransport(httpx.BaseTransport):
    def handle_request(self, request: httpx.Request) -> httpx.Response:
        headers = {
            k: v
            for k, v in request.headers.items()
            if k.lower() not in ("host", "content-length", "connection")
        }
        kwargs = {
            "method": request.method,
            "headers": headers,
        }
        body = request.read()
        if body and request.method.upper() not in ("GET", "HEAD"):
            kwargs["body"] = body

        async def _send():
            resp = await pyfetch(str(request.url), **kwargs)
            content = await resp.bytes()
            resp_headers = {
                k: v
                for k, v in resp.headers.items()
                if k.lower() not in ("content-encoding", "content-length", "transfer-encoding")
            }
            return resp.status, resp_headers, content

        status, resp_headers, content = run_sync(_send())
        return httpx.Response(
            status_code=status,
            headers=resp_headers,
            content=content,
            request=request,
        )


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
                transport=WorkersFetchTransport() if IN_CLOUDFLARE_WORKER else None,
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