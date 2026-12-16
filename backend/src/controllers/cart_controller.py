from flask import Blueprint, request, jsonify
from controllers.auth_controller import _extract_bearer_token, auth_service
from services.cart_service import CartService

cart_bp = Blueprint("cart", __name__, url_prefix="/api/cart")
cart_service = CartService()


def _resolve_owner():
    token = _extract_bearer_token()
    if token:
        user = auth_service.verify_token(token)
        if user:
            return user["id"], None
    guest_id = request.headers.get("X-Guest-Session-Id", "").strip() or None
    return None, guest_id


@cart_bp.get("")
def get_cart():
    user_id, guest_id = _resolve_owner()
    if user_id is None and not guest_id:
        return jsonify({"items": [], "total_qty": 0, "subtotal": 0.0}), 200
    return jsonify(cart_service.get_cart(user_id=user_id, guest_session_id=guest_id)), 200


@cart_bp.post("/items")
def add_cart_item():
    user_id, guest_id = _resolve_owner()
    if user_id is None and not guest_id:
        return jsonify({"error": "Missing user session or X-Guest-Session-Id header."}), 400

    body = request.get_json(silent=True) or {}
    item_id = body.get("item_id", "").strip()
    try:
        quantity = int(body.get("quantity", 1))
        if not item_id:
            raise ValueError("item_id is required.")
        cart = cart_service.add_item(item_id, quantity, user_id=user_id, guest_session_id=guest_id)
        return jsonify(cart), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 404


@cart_bp.patch("/items/<item_id>")
def update_cart_item(item_id: str):
    user_id, guest_id = _resolve_owner()
    if user_id is None and not guest_id:
        return jsonify({"error": "Missing user session or X-Guest-Session-Id header."}), 400

    body = request.get_json(silent=True) or {}
    try:
        quantity = int(body.get("quantity", 0))
        cart = cart_service.update_item(item_id, quantity, user_id=user_id, guest_session_id=guest_id)
        return jsonify(cart), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 404


@cart_bp.delete("/items/<item_id>")
def remove_cart_item(item_id: str):
    user_id, guest_id = _resolve_owner()
    if user_id is None and not guest_id:
        return jsonify({"error": "Missing user session or X-Guest-Session-Id header."}), 400

    cart = cart_service.remove_item(item_id, user_id=user_id, guest_session_id=guest_id)
    return jsonify(cart), 200


@cart_bp.post("/merge")
def merge_cart():
    token = _extract_bearer_token()
    user = auth_service.verify_token(token) if token else None
    if not user:
        return jsonify({"error": "Sign in required to merge cart."}), 401

    guest_id = request.headers.get("X-Guest-Session-Id", "").strip()
    cart = cart_service.merge_guest_cart(guest_id, user["id"])
    return jsonify(cart), 200