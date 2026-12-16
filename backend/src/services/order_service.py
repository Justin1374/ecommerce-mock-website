from typing import List
from dao.cart_dao import SupabaseCartDAO
from dao.order_dao import SupabaseOrderDAO
from dao.product_dao import SupabaseProductDAO
from services.cart_service import get_product_stock, get_stock_column
from services.payment_service import PaymentService

TAX_RATE = 0.13
FREE_SHIPPING_THRESHOLD = 100.0
FLAT_SHIPPING_COST = 9.99


class OrderService:
    def __init__(self):
        self.cart_dao = SupabaseCartDAO()
        self.order_dao = SupabaseOrderDAO()
        self.product_dao = SupabaseProductDAO()
        self.payment_service = PaymentService()

    def _build_default_address(self, user: dict) -> str:
        parts = [
            user.get("street", ""),
            user.get("city", ""),
            user.get("province", ""),
            user.get("postal_code", ""),
            user.get("country", ""),
        ]
        return ", ".join(p.strip() for p in parts if p and p.strip())

    def _mask_payment(self, raw_card: str, user: dict) -> str:
        raw_card = (raw_card or "").strip()
        if raw_card:
            digits = "".join(ch for ch in raw_card if ch.isdigit())
            if len(digits) >= 4:
                return f"**** **** **** {digits[-4:]}"
        if user.get("card_masked"):
            return user["card_masked"]
        if user.get("card_last4"):
            return f"**** **** **** {user['card_last4']}"
        return ""

    def checkout(self, user: dict, payload: dict) -> dict:
        cart_rows = self.cart_dao.get_by_owner(user_id=user["id"])
        if not cart_rows:
            raise ValueError("Your shopping cart is empty.")

        # Batch-fetch all products in the cart (1 request)
        products = self.product_dao.get_by_ids([row["item_id"] for row in cart_rows])
        product_map = {p["item_id"]: p for p in products}

        validated = []
        subtotal = 0.0
        for row in cart_rows:
            product = product_map.get(row["item_id"])
            if not product:
                raise ValueError(f"Item {row['item_id']} is no longer available.")

            qty = int(row["quantity"])
            stock = get_product_stock(product)
            if qty > stock:
                raise ValueError(
                    f"Not enough stock for {product.get('name', row['item_id'])}. "
                    f"Requested {qty}, only {stock} available."
                )

            price = float(product.get("price", 0))
            subtotal = round(subtotal + price * qty, 2)
            validated.append((product, qty, stock, price))

        # Resolve shipping & payment (temporary checkout overrides saved profile)
        shipping_name = (
            payload.get("shipping_name")
            or f"{user.get('first_name', '')} {user.get('last_name', '')}".strip()
        ).strip()
        shipping_address = (
            payload.get("shipping_address") or self._build_default_address(user)
        ).strip()
        payment_summary = self._mask_payment(
            payload.get("card_number") or payload.get("payment_summary", ""),
            user,
        )

        if not shipping_name or not shipping_address:
            raise ValueError("Shipping name and address are required.")
        if not payment_summary:
            raise ValueError("Valid credit card information is required.")

        # Calculate totals
        shipping_cost = 0.0 if subtotal >= FREE_SHIPPING_THRESHOLD else FLAT_SHIPPING_COST
        tax = round(subtotal * TAX_RATE, 2)
        total = round(subtotal + shipping_cost + tax, 2)

        # Run simulated payment authorization (does NOT alter cart/stock on failure)
        approved, message = self.payment_service.authorize(total, payment_summary)
        if not approved:
            raise PermissionError(message)

        # Create order & bulk-insert order_items (2 requests total)
        order = self.order_dao.create_order({
            "user_id": user["id"],
            "subtotal": subtotal,
            "shipping_cost": shipping_cost,
            "tax": tax,
            "total": total,
            "status": "Not Shipped",
            "shipping_name": shipping_name,
            "shipping_address": shipping_address,
            "payment_summary": payment_summary,
        })

        items_payload = [
            {
                "order_id": order["id"],
                "item_id": product["item_id"],
                "product_name": product.get("name", ""),
                "brand": product.get("brand", ""),
                "unit_price": price,
                "quantity": qty,
            }
            for product, qty, _, price in validated
        ]
        created_items = self.order_dao.create_order_items(items_payload)

        # Decrement product inventory and clear user's cart
        for product, qty, stock, _ in validated:
            stock_col = get_stock_column(product)
            self.product_dao.update(product["item_id"], {stock_col: stock - qty})

        self.cart_dao.clear_owner(user_id=user["id"])

        return {**order, "items": created_items}

    def get_user_orders(self, user_id) -> List[dict]:
        orders = self.order_dao.get_orders_by_user(user_id)
        if not orders:
            return []

        all_items = self.order_dao.get_order_items_by_order_ids([o["id"] for o in orders])
        items_by_order = {}
        for item in all_items:
            items_by_order.setdefault(item["order_id"], []).append(item)

        for order in orders:
            order["items"] = items_by_order.get(order["id"], [])
        return orders