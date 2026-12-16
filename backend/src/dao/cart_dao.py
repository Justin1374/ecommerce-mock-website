from datetime import datetime, timezone
from typing import List, Optional
from dao.db_client import SupabaseRestClient


class SupabaseCartDAO:
    def __init__(self):
        self.db = SupabaseRestClient()
        self.table = "cart_items"

    def _owner_filter(self, user_id=None, guest_session_id=None) -> tuple[str, str]:
        if user_id is not None:
            return ("user_id", f"eq.{user_id}")
        if guest_session_id:
            return ("guest_session_id", f"eq.{guest_session_id}")
        raise ValueError("Missing user_id or guest_session_id")

    def get_by_owner(self, user_id=None, guest_session_id=None) -> List[dict]:
        owner = self._owner_filter(user_id, guest_session_id)
        return self.db.select(self.table, [("select", "*"), owner, ("order", "id.asc")])

    def get_item(self, item_id: str, user_id=None, guest_session_id=None) -> Optional[dict]:
        owner = self._owner_filter(user_id, guest_session_id)
        rows = self.db.select(
            self.table,
            [("select", "*"), owner, ("item_id", f"eq.{item_id}")],
        )
        return rows[0] if rows else None

    def add_item(self, item_id: str, quantity: int, user_id=None, guest_session_id=None) -> dict:
        payload = {
            "item_id": item_id,
            "quantity": quantity,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        if user_id is not None:
            payload["user_id"] = user_id
        else:
            payload["guest_session_id"] = guest_session_id

        rows = self.db.insert(self.table, payload)
        return rows[0]

    def update_quantity(self, row_id, quantity: int) -> Optional[dict]:
        rows = self.db.update(
            self.table,
            [("id", f"eq.{row_id}")],
            {
                "quantity": quantity,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        return rows[0] if rows else None

    def delete_row(self, row_id) -> bool:
        rows = self.db.delete(self.table, [("id", f"eq.{row_id}")])
        return len(rows) > 0

    def clear_owner(self, user_id=None, guest_session_id=None) -> None:
        owner = self._owner_filter(user_id, guest_session_id)
        self.db.delete(self.table, [owner])