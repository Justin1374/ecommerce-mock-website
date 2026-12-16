from abc import ABC, abstractmethod
from dao.db_client import SupabaseRestClient


class BaseUserDAO(ABC):
    @abstractmethod
    def get_by_email(self, email: str) -> dict | None:
        pass

    @abstractmethod
    def get_by_id(self, user_id: str) -> dict | None:
        pass

    @abstractmethod
    def create_user(self, payload: dict) -> dict | None:
        pass

    @abstractmethod
    def update_user(self, user_id: str, payload: dict) -> dict | None:
        raise NotImplementedError

    @abstractmethod
    def get_all_users(self) -> list[dict]:
        pass

    @abstractmethod
    def delete_user(self, user_id: str) -> bool:
        pass


class SupabaseUserDAO(BaseUserDAO):
    def __init__(self):
        self.db = SupabaseRestClient()
        self.table = "users"

    def get_by_email(self, email: str) -> dict | None:
        params = [
            ("select", "*"),
            ("email", f"eq.{email}"),
            ("limit", "1"),
        ]
        rows = self.db.select(self.table, params=params)
        return rows[0] if rows else None

    def get_by_id(self, user_id: str) -> dict | None:
        params = [
            ("select", "*"),
            ("id", f"eq.{user_id}"),
            ("limit", "1"),
        ]
        rows = self.db.select(self.table, params=params)
        return rows[0] if rows else None

    def create_user(self, payload: dict) -> dict | None:
        rows = self.db.insert(self.table, payload)
        return rows[0] if rows else None

    def update_user(self, user_id: str, payload: dict) -> dict | None:
        rows = self.db.update(
            self.table,
            [("id", f"eq.{user_id}")],
            payload,
        )
        return rows[0] if rows else None

    def get_all_users(self) -> list[dict]:
        return self.db.select(
            self.table,
            [("select", "*"), ("order", "created_at.desc")],
        )

    def delete_user(self, user_id: str) -> bool:
        rows = self.db.delete(self.table, [("id", f"eq.{user_id}")])
        return len(rows) > 0
