from datetime import datetime, timedelta, timezone
from typing import Any
import uuid
import httpx

from dao.order_dao import SupabaseOrderDAO
from dao.product_dao import SupabaseProductDAO
from dao.user_dao import SupabaseUserDAO
from services.auth_service import AuthService


ALLOWED_ORDER_STATUSES = {"Not Shipped", "Shipped", "Delivered", "Cancelled"}
LOW_STOCK_THRESHOLD = 10


def _parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


class AdminService:
    def __init__(self):
        self.order_dao = SupabaseOrderDAO()
        self.product_dao = SupabaseProductDAO()
        self.user_dao = SupabaseUserDAO()
        self.auth_service = AuthService(self.user_dao)

    # ---------- Helpers ----------

    def _enrich_orders(self, orders: list[dict], users_map: dict[str, dict] | None = None) -> list[dict]:
        if not orders:
            return []

        all_items = self.order_dao.get_order_items_by_order_ids([o["id"] for o in orders])
        items_by_order: dict[Any, list[dict]] = {}
        for item in all_items:
            items_by_order.setdefault(item["order_id"], []).append(item)

        if users_map is None:
            users_map = {u["id"]: u for u in self.user_dao.get_all_users()}

        enriched = []
        for order in orders:
            user = users_map.get(order.get("user_id"))
            customer_name = (
                f"{user.get('first_name', '')} {user.get('last_name', '')}".strip()
                if user
                else (order.get("shipping_name") or "Unknown Customer")
            )
            enriched.append({
                **order,
                "customer_name": customer_name or (user.get("username", "") if user else "Unknown Customer"),
                "customer_email": user.get("email", "") if user else "",
                "items": items_by_order.get(order["id"], []),
            })
        return enriched

    # ---------- Dashboard ----------

    def get_dashboard_summary(self) -> dict:
        orders = self.order_dao.get_all_orders()
        users = self.user_dao.get_all_users()
        products = self.product_dao.get_all()
        all_items = self.order_dao.get_order_items_by_order_ids([o["id"] for o in orders]) if orders else []

        total_sales = round(sum(float(o.get("total") or 0) for o in orders), 2)
        customer_count = sum(1 for u in users if (u.get("role") or "customer").lower() != "admin")

        # Build last 6 calendar months buckets
        now = datetime.now(timezone.utc)
        months = []
        for offset in range(5, -1, -1):
            year = now.year
            month = now.month - offset
            while month <= 0:
                month += 12
                year -= 1
            months.append((year, month))

        monthly_totals = {ym: 0.0 for ym in months}
        for order in orders:
            dt = _parse_iso_datetime(order.get("created_at"))
            if dt:
                key = (dt.year, dt.month)
                if key in monthly_totals:
                    monthly_totals[key] = round(monthly_totals[key] + float(order.get("total") or 0), 2)

        monthly_sales = [
            {
                "label": datetime(y, m, 1).strftime("%b"),
                "year": y,
                "month": m,
                "total": monthly_totals[(y, m)],
            }
            for y, m in months
        ]

        # Top 3 brands by revenue
        brand_stats: dict[str, dict[str, float | int]] = {}
        for item in all_items:
            brand = (item.get("brand") or "").strip() or "Unbranded"
            qty = int(item.get("quantity") or 0)
            revenue = float(item.get("unit_price") or 0) * qty
            entry = brand_stats.setdefault(brand, {"units": 0, "revenue": 0.0})
            entry["units"] += qty
            entry["revenue"] = round(entry["revenue"] + revenue, 2)

        top_brands = [
            {"brand": brand, "units": data["units"], "revenue": data["revenue"]}
            for brand, data in sorted(
                brand_stats.items(),
                key=lambda kv: (kv[1]["revenue"], kv[1]["units"]),
                reverse=True,
            )[:3]
        ]

        return {
            "total_sales": total_sales,
            "total_orders": len(orders),
            "total_customers": customer_count,
            "total_products": len(products),
            "monthly_sales": monthly_sales,
            "top_brands": top_brands,
        }

    # ---------- Sales History ----------

    def get_sales_history(
        self,
        customer_query: str = "",
        product_query: str = "",
        date_range: str = "6m",
        start_date: str = "",
        end_date: str = "",
    ) -> dict:
        orders = self._enrich_orders(self.order_dao.get_all_orders())

        now = datetime.now(timezone.utc)
        cutoff = None
        if date_range == "30d":
            cutoff = now - timedelta(days=30)
        elif date_range == "6m":
            cutoff = now - timedelta(days=180)
        elif date_range == "12m":
            cutoff = now - timedelta(days=365)

        start_dt = _parse_iso_datetime(f"{start_date}T00:00:00+00:00") if start_date else None
        end_dt = _parse_iso_datetime(f"{end_date}T23:59:59+00:00") if end_date else None

        cust_q = customer_query.strip().lower()
        prod_q = product_query.strip().lower()

        filtered = []
        for order in orders:
            dt = _parse_iso_datetime(order.get("created_at"))
            if cutoff and dt and dt < cutoff:
                continue
            if start_dt and dt and dt < start_dt:
                continue
            if end_dt and dt and dt > end_dt:
                continue

            if cust_q:
                haystack = " ".join([
                    str(order.get("customer_name") or ""),
                    str(order.get("customer_email") or ""),
                    str(order.get("shipping_name") or ""),
                    str(order.get("id") or ""),
                ]).lower()
                if cust_q not in haystack:
                    continue

            if prod_q:
                items = order.get("items") or []
                matched_product = any(
                    prod_q in f"{it.get('product_name', '')} {it.get('brand', '')} {it.get('item_id', '')}".lower()
                    for it in items
                )
                if not matched_product:
                    continue

            filtered.append(order)

        total_revenue = round(sum(float(o.get("total") or 0) for o in filtered), 2)
        return {
            "orders": filtered,
            "total_revenue": total_revenue,
            "total_orders": len(filtered),
        }

    def update_order_status(self, order_id: int, status: str) -> dict:
        status = (status or "").strip()
        if status not in ALLOWED_ORDER_STATUSES:
            raise ValueError(f"Invalid status. Allowed: {', '.join(sorted(ALLOWED_ORDER_STATUSES))}.")
        updated = self.order_dao.update_order_status(order_id, status)
        if not updated:
            raise LookupError("Order not found.")
        return updated

    # ---------- Inventory ----------

    def get_inventory(self, search: str = "", category: str = "") -> dict:
        all_products = self.product_dao.get_all({"sort_by": "name_asc"})
        categories = sorted({p.get("category", "").strip() for p in all_products if p.get("category")})

        low_stock = sum(1 for p in all_products if 0 < int(p.get("quantity") or 0) <= LOW_STOCK_THRESHOLD)
        out_of_stock = sum(1 for p in all_products if int(p.get("quantity") or 0) <= 0)

        filters: dict[str, Any] = {"sort_by": "name_asc"}
        if search.strip():
            filters["search"] = search.strip()
        if category.strip() and category.strip().lower() != "all":
            filters["categories"] = [category.strip()]

        products = self.product_dao.get_all(filters) if (search.strip() or (category.strip() and category.strip().lower() != "all")) else all_products

        return {
            "products": products,
            "categories": categories,
            "stats": {
                "total": len(all_products),
                "low_stock": low_stock,
                "out_of_stock": out_of_stock,
            },
        }

    def create_product(self, data: dict) -> dict:
        name = str(data.get("name") or "").strip()
        category = str(data.get("category") or "").strip()
        brand = str(data.get("brand") or "").strip()
        description = str(data.get("description") or "").strip()
        image_url = str(data.get("image_url") or "").strip() or None

        if not name or not category:
            raise ValueError("Product name and category are required.")

        try:
            price = round(float(data.get("price")), 2)
            quantity = int(data.get("quantity", 0))
        except (TypeError, ValueError) as exc:
            raise ValueError("Price must be a number and stock quantity must be an integer.") from exc

        if price < 0 or quantity < 0:
            raise ValueError("Price and stock quantity cannot be negative.")

        item_id = str(data.get("item_id") or "").strip() or f"p-{uuid.uuid4().hex[:8]}"

        payload = {
            "item_id": item_id,
            "name": name,
            "brand": brand,
            "category": category,
            "description": description,
            "price": price,
            "quantity": quantity,
            "image_url": image_url,
        }

        try:
            return self.product_dao.create(payload)
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == 409:
                raise LookupError("A product with that item ID already exists.") from exc
            raise

    def update_product(self, item_id: str, data: dict) -> dict:
        updates: dict[str, Any] = {}

        for text_field in ("name", "brand", "category", "description"):
            if text_field in data and data[text_field] is not None:
                val = str(data[text_field]).strip()
                if text_field in ("name", "category") and not val:
                    raise ValueError(f"{text_field.title()} cannot be empty.")
                updates[text_field] = val

        if "image_url" in data:
            val = str(data["image_url"] or "").strip()
            updates["image_url"] = val or None

        if "price" in data and data["price"] is not None:
            try:
                price = round(float(data["price"]), 2)
            except (TypeError, ValueError) as exc:
                raise ValueError("Price must be a valid number.") from exc
            if price < 0:
                raise ValueError("Price cannot be negative.")
            updates["price"] = price

        if "quantity" in data and data["quantity"] is not None:
            try:
                quantity = int(data["quantity"])
            except (TypeError, ValueError) as exc:
                raise ValueError("Quantity must be an integer.") from exc
            if quantity < 0:
                raise ValueError("Quantity cannot be negative.")
            updates["quantity"] = quantity

        if not updates:
            raise ValueError("No valid product fields provided.")

        updated = self.product_dao.update(item_id, updates)
        if not updated:
            raise LookupError("Product not found.")
        return updated

    def delete_product(self, item_id: str) -> None:
        try:
            deleted = self.product_dao.delete(item_id)
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == 409:
                raise ValueError("Cannot delete a product linked to existing orders.") from exc
            raise
        if not deleted:
            raise LookupError("Product not found.")

    # ---------- Customer Accounts ----------

    def get_customers(self) -> dict:
        users = self.user_dao.get_all_users()
        orders = self.order_dao.get_all_orders()

        order_counts: dict[str, int] = {}
        total_spent: dict[str, float] = {}
        for o in orders:
            uid = o.get("user_id")
            if uid:
                order_counts[uid] = order_counts.get(uid, 0) + 1
                total_spent[uid] = round(total_spent.get(uid, 0.0) + float(o.get("total") or 0), 2)

        serialized = []
        for row in users:
            user_data = self.auth_service._serialize_user(row)
            user_data["phone"] = row.get("phone") or ""
            user_data["created_at"] = row.get("created_at")
            user_data["order_count"] = order_counts.get(row["id"], 0)
            user_data["total_spent"] = total_spent.get(row["id"], 0.0)
            serialized.append(user_data)

        return {
            "users": serialized,
            "total_customers": sum(1 for u in serialized if (u.get("role") or "customer").lower() != "admin"),
        }

    def get_customer_detail(self, user_id: str) -> dict:
        row = self.user_dao.get_by_id(user_id)
        if not row:
            raise LookupError("User not found.")

        user_data = self.auth_service._serialize_user(row)
        user_data["phone"] = row.get("phone") or ""
        user_data["created_at"] = row.get("created_at")

        orders = self.order_dao.get_orders_by_user(user_id)
        enriched_orders = self._enrich_orders(orders, users_map={user_id: row})
        return {"user": user_data, "orders": enriched_orders}

    def update_customer(self, user_id: str, updates: dict) -> dict:
        allowed_fields = self.auth_service.EDITABLE_FIELDS | {"phone", "role"}
        clean_payload: dict[str, Any] = {}

        for field in allowed_fields:
            if field in updates and updates[field] is not None:
                clean_payload[field] = str(updates[field]).strip()

        if "role" in clean_payload:
            role_val = clean_payload["role"].lower()
            if role_val not in ("customer", "admin"):
                raise ValueError("Role must be 'customer' or 'admin'.")
            clean_payload["role"] = role_val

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
            raise ValueError("No valid customer fields provided.")

        try:
            updated = self.user_dao.update_user(user_id, clean_payload)
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == 409:
                raise LookupError("That username is already taken.") from exc
            raise

        if not updated:
            raise LookupError("User not found.")

        result = self.auth_service._serialize_user(updated)
        result["phone"] = updated.get("phone") or ""
        return result

    def delete_customer(self, target_user_id: str, acting_admin_id: str) -> None:
        if target_user_id == acting_admin_id:
            raise ValueError("You cannot delete your own admin account.")
        try:
            deleted = self.user_dao.delete_user(target_user_id)
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == 409:
                raise ValueError("Cannot delete a customer who has existing orders or cart records.") from exc
            raise
        if not deleted:
            raise LookupError("User not found.")