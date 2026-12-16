from typing import Any, Dict, List, Optional
from dao.base_dao import BaseProductDAO
from dao.db_client import SupabaseRestClient


class SupabaseProductDAO(BaseProductDAO):
    def __init__(self):
        self.db = SupabaseRestClient()
        self.table = "products"

    def get_all(self, filters: Dict[str, Any] | None = None) -> List[dict]:
        filters = filters or {}
        params: list[tuple[str, str]] = [("select", "*")]

        if filters.get("categories"):
            cats = ",".join(f'"{c}"' for c in filters["categories"])
            params.append(("category", f"in.({cats})"))

        if filters.get("brands"):
            brands = ",".join(f'"{b}"' for b in filters["brands"])
            params.append(("brand", f"in.({brands})"))

        if filters.get("min_price") is not None:
            params.append(("price", f"gte.{filters['min_price']}"))

        if filters.get("max_price") is not None:
            params.append(("price", f"lte.{filters['max_price']}"))

        if filters.get("search"):
            kw = filters["search"].strip().replace(",", "")
            params.append((
                "or",
                f"(name.ilike.*{kw}*,description.ilike.*{kw}*,brand.ilike.*{kw}*,category.ilike.*{kw}*)",
            ))

        sort_map = {
            "price_asc": "price.asc",
            "price_desc": "price.desc",
            "name_asc": "name.asc",
            "name_desc": "name.desc",
        }
        order_val = sort_map.get(filters.get("sort_by", "price_asc"), "price.asc")
        params.append(("order", order_val))

        return self.db.select(self.table, params)

    def get_by_id(self, item_id: str) -> Optional[dict]:
        rows = self.db.select(self.table, [("select", "*"), ("item_id", f"eq.{item_id}")])
        return rows[0] if rows else None

    def get_by_ids(self, item_ids: List[str]) -> List[dict]:
        unique_ids = list(dict.fromkeys(i for i in item_ids if i))
        if not unique_ids:
            return []
        formatted = ",".join(f'"{i}"' for i in unique_ids)
        return self.db.select(self.table, [("select", "*"), ("item_id", f"in.({formatted})")])

    def create(self, product_data: dict) -> dict:
        rows = self.db.insert(self.table, product_data)
        return rows[0]

    def update(self, item_id: str, updates: dict) -> Optional[dict]:
        rows = self.db.update(self.table, [("item_id", f"eq.{item_id}")], updates)
        return rows[0] if rows else None

    def delete(self, item_id: str) -> bool:
        rows = self.db.delete(self.table, [("item_id", f"eq.{item_id}")])
        return len(rows) > 0