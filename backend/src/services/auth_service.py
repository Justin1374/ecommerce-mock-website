import httpx
import hashlib
import hmac
import secrets
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from config import Config
from dao.user_dao import BaseUserDAO, SupabaseUserDAO


def hash_password(password: str) -> str:
        salt = secrets.token_hex(16)
        digest = hmac.new(salt.encode("utf-8"), password.encode("utf-8"), hashlib.sha256).hexdigest()
        return f"hmac_sha256${salt}${digest}"


def verify_password(stored_hash: str, password: str) -> bool:
    try:
        scheme, salt, expected_digest = stored_hash.split("$", 2)
    except (ValueError, AttributeError):
        return False
    if scheme != "hmac_sha256":
        return False
    actual_digest = hmac.new(salt.encode("utf-8"), password.encode("utf-8"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(actual_digest, expected_digest)

class AuthService:
    EDITABLE_FIELDS = {
        "username",
        "first_name",
        "last_name",
        "street",
        "city",
        "province",
        "country",
        "postal_code",
        "cardholder_name",
        "card_last4",
    }

    def __init__(self, user_dao: BaseUserDAO | None = None):
        self.user_dao = user_dao or SupabaseUserDAO()
        secret = getattr(Config, "SECRET_KEY", None) or "dev-secret-change-me"
        self.serializer = URLSafeTimedSerializer(secret)

    def _serialize_user(self, row: dict) -> dict:
        return {
            "id": row["id"],
            "email": row["email"],
            "username": row.get("username", ""),
            "first_name": row.get("first_name", ""),
            "last_name": row.get("last_name", ""),
            "role": row.get("role", "customer"),
            "street": row.get("street", ""),
            "city": row.get("city", ""),
            "province": row.get("province", ""),
            "country": row.get("country", ""),
            "postal_code": row.get("postal_code", ""),
            "cardholder_name": row.get("cardholder_name", ""),
            "card_last4": row.get("card_last4", ""),
            "card_masked": row.get("card_masked") or "",
        }

    def generate_token(self, user_row: dict) -> str:
        return self.serializer.dumps({
            "user_id": user_row["id"],  # Match your PK column name
            "email": user_row["email"],
        })

    def verify_token(self, token: str, max_age: int = 86400) -> dict | None:
        try:
            payload = self.serializer.loads(token, max_age=max_age)
            user = self.user_dao.get_by_id(payload["user_id"])
            return self._serialize_user(user) if user else None
        except (BadSignature, SignatureExpired):
            return None

    def register(self, first_name: str, last_name: str, email: str, password: str) -> dict:
        first_name = first_name.strip()
        last_name = last_name.strip()
        email = email.strip().lower()

        if not first_name or not last_name or not email or not password:
            raise ValueError("First name, last name, email, and password are required.")
        if len(password) < 6:
            raise ValueError("Password must be at least 6 characters.")
        if self.user_dao.get_by_email(email):
            raise LookupError("An account with that email already exists.")

        payload = {
            "username": email,
            "first_name": first_name,
            "last_name": last_name,
            "email": email,
            "password_hash": hash_password(password),
        }

        try:
            created = self.user_dao.create_user(payload)
        except httpx.HTTPStatusError as exc:
            print("SUPABASE ERROR:", exc.response.status_code, exc.response.text)
            if exc.response.status_code == 409:
                raise LookupError("An account with that email already exists.") from exc
            raise

        return {
            "user": self._serialize_user(created),
            "token": self.generate_token(created),
        }

    def login(self, email: str, password: str) -> dict:
        email = email.strip().lower()
        user = self.user_dao.get_by_email(email)

        if not user or not verify_password(user["password_hash"], password):
            raise PermissionError("Invalid email or password.")

        return {
            "user": self._serialize_user(user),
            "token": self.generate_token(user),
        }

    def update_profile(self, user_id: str, updates: dict) -> dict:
        clean_payload = {}

        for field in self.EDITABLE_FIELDS:
            if field in updates and updates[field] is not None:
                clean_payload[field] = str(updates[field]).strip()

        # Only keeps last 4 digits of a card number if more are entered
        if "card_last4" in clean_payload:
            digits = "".join(ch for ch in clean_payload["card_last4"] if ch.isdigit())
            if digits:
                last4 = digits[-4:]
                clean_payload["card_last4"] = last4
                clean_payload["card_masked"] = f"**** **** **** {last4}"
            else:
                clean_payload["card_last4"] = ""
                clean_payload["card_masked"] = ""

        for required in ("username", "first_name", "last_name"):
            if required in clean_payload and not clean_payload[required]:
                raise ValueError(f"{required.replace('_', ' ').title()} cannot be empty.")

        if not clean_payload:
            raise ValueError("No valid profile fields provided.")

        try:
            updated = self.user_dao.update_user(user_id, clean_payload)
        except httpx.HTTPStatusError as exc:
            print("SUPABASE UPDATE ERROR:", exc.response.status_code, exc.response.text)
            if exc.response.status_code == 409:
                raise LookupError("That username is already taken.") from exc
            raise

        if not updated:
            raise LookupError("User not found.")

        return self._serialize_user(updated)