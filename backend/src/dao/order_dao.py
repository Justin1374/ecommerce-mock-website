from typing import List
from dao.db_client import SupabaseRestClient


class SupabaseOrderDAO:
    def __init__(self):
        self.db = SupabaseRestClient()
        self.orders_table = "orders"
        self.items_table = "order_items"

    def create_order(self, order_data: dict) -> dict:
        rows = self.db.insert(self.orders_table, order_data)
        return rows[0]


    def get_orders_by_user(self, user_id) -> List[dict]:
        return self.db.select(
            self.orders_table,
            [("select", "*"), ("user_id", f"eq.{user_id}"), ("order", "created_at.desc")],
        )

    def create_order_items(self, items: List[dict]) -> List[dict]:
        if not items:
            return []
        return self.db.insert(self.items_table, items)

    def get_order_items_by_order_ids(self, order_ids: List) -> List[dict]:
        unique_ids = list(dict.fromkeys(oid for oid in order_ids if oid is not None))
        if not unique_ids:
            return []
        formatted = ",".join(
            str(oid) if isinstance(oid, int) else f'"{oid}"'
            for oid in unique_ids
        )
        return self.db.select(
            self.items_table,
            [("select", "*"), ("order_id", f"in.({formatted})")],
        )

    def get_order_items(self, order_id) -> List[dict]:
        return self.db.select(
            self.items_table,
            [("select", "*"), ("order_id", f"eq.{order_id}")],
        )

    def get_all_orders(self) -> List[dict]:
        return self.db.select(
            self.orders_table,
            [("select", "*"), ("order", "created_at.desc")],
        )

    def update_order_status(self, order_id: int, status: str) -> dict | None:
        rows = self.db.update(
            self.orders_table,
            [("id", f"eq.{order_id}")],
            {"status": status},
        )
        return rows[0] if rows else None