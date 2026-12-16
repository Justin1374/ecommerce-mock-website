from dao.cart_dao import SupabaseCartDAO
from dao.product_dao import SupabaseProductDAO


def get_product_stock(product: dict) -> int:
    for col in ("quantity", "stock", "stock_quantity"):
        if col in product and product[col] is not None:
            return int(product[col])
    return 0


def get_stock_column(product: dict) -> str:
    for col in ("quantity", "stock", "stock_quantity"):
        if col in product:
            return col
    return "quantity"


class CartService:
    def __init__(self):
        self.cart_dao = SupabaseCartDAO()
        self.product_dao = SupabaseProductDAO()

    def get_cart(self, user_id=None, guest_session_id=None) -> dict:
        rows = self.cart_dao.get_by_owner(user_id=user_id, guest_session_id=guest_session_id)
        if not rows:
            return {"items": [], "total_qty": 0, "subtotal": 0.0}

        products = self.product_dao.get_by_ids([row["item_id"] for row in rows])
        product_map = {p["item_id"]: p for p in products}

        items = []
        total_qty = 0
        subtotal = 0.0

        for row in rows:
            product = product_map.get(row["item_id"])
            if not product:
                continue

            qty = int(row["quantity"])
            price = float(product.get("price", 0))
            line_total = round(price * qty, 2)
            total_qty += qty
            subtotal = round(subtotal + line_total, 2)

            items.append({
                "id": row["id"],
                "item_id": row["item_id"],
                "name": product.get("name", ""),
                "brand": product.get("brand", ""),
                "price": price,
                "image": product.get("image_url") or product.get("image") or "",
                "quantity": qty,
                "stock": get_product_stock(product),
                "line_total": line_total,
            })

        return {
            "items": items,
            "total_qty": total_qty,
            "subtotal": subtotal,
        }

    def add_item(self, item_id: str, quantity: int, user_id=None, guest_session_id=None) -> dict:
        if quantity < 1:
            raise ValueError("Quantity must be at least 1.")

        product = self.product_dao.get_by_id(item_id)
        if not product:
            raise LookupError("Product not found.")

        stock = get_product_stock(product)
        existing = self.cart_dao.get_item(item_id, user_id=user_id, guest_session_id=guest_session_id)
        new_qty = (int(existing["quantity"]) if existing else 0) + quantity

        if new_qty > stock:
            raise ValueError(f"Only {stock} in stock for {product.get('name', item_id)}.")

        if existing:
            self.cart_dao.update_quantity(existing["id"], new_qty)
        else:
            self.cart_dao.add_item(item_id, new_qty, user_id=user_id, guest_session_id=guest_session_id)

        return self.get_cart(user_id=user_id, guest_session_id=guest_session_id)

    def update_item(self, item_id: str, quantity: int, user_id=None, guest_session_id=None) -> dict:
        existing = self.cart_dao.get_item(item_id, user_id=user_id, guest_session_id=guest_session_id)
        if not existing:
            raise LookupError("Item not found in cart.")

        if quantity <= 0:
            self.cart_dao.delete_row(existing["id"])
            return self.get_cart(user_id=user_id, guest_session_id=guest_session_id)

        product = self.product_dao.get_by_id(item_id)
        if not product:
            raise LookupError("Product not found.")

        stock = get_product_stock(product)
        if quantity > stock:
            raise ValueError(f"Only {stock} in stock for {product.get('name', item_id)}.")

        self.cart_dao.update_quantity(existing["id"], quantity)
        return self.get_cart(user_id=user_id, guest_session_id=guest_session_id)

    def remove_item(self, item_id: str, user_id=None, guest_session_id=None) -> dict:
        existing = self.cart_dao.get_item(item_id, user_id=user_id, guest_session_id=guest_session_id)
        if existing:
            self.cart_dao.delete_row(existing["id"])
        return self.get_cart(user_id=user_id, guest_session_id=guest_session_id)
    
    def merge_guest_cart(self, guest_session_id: str, user_id) -> dict:
        if not guest_session_id:
            return self.get_cart(user_id=user_id)

        guest_rows = self.cart_dao.get_by_owner(guest_session_id=guest_session_id)
        if not guest_rows:
            return self.get_cart(user_id=user_id)

        user_rows = self.cart_dao.get_by_owner(user_id=user_id)
        user_map = {row["item_id"]: row for row in user_rows}

        products = self.product_dao.get_by_ids([row["item_id"] for row in guest_rows])
        product_map = {p["item_id"]: p for p in products}

        for row in guest_rows:
            item_id = row["item_id"]
            product = product_map.get(item_id)
            stock = get_product_stock(product) if product else 0

            if stock > 0:
                existing = user_map.get(item_id)
                merged_qty = min(
                    (int(existing["quantity"]) if existing else 0) + int(row["quantity"]),
                    stock,
                )
                if existing:
                    self.cart_dao.update_quantity(existing["id"], merged_qty)
                else:
                    self.cart_dao.add_item(item_id, merged_qty, user_id=user_id)

        # Delete all guest cart rows in 1 request instead of 1 per row
        self.cart_dao.clear_owner(guest_session_id=guest_session_id)
        return self.get_cart(user_id=user_id)