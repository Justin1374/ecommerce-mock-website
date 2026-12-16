from flask import Blueprint, request, jsonify
from controllers.auth_controller import _extract_bearer_token, auth_service
from services.order_service import OrderService

order_bp = Blueprint("orders", __name__, url_prefix="/api/orders")
order_service = OrderService()


@order_bp.post("")
def create_order():
    token = _extract_bearer_token()
    user = auth_service.verify_token(token) if token else None
    if not user:
        return jsonify({"error": "Please sign in to place an order."}), 401

    body = request.get_json(silent=True) or {}
    try:
        order = order_service.checkout(user, body)
        return jsonify({"order": order}), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except PermissionError as e:
        return jsonify({"error": str(e)}), 402


@order_bp.get("")
def list_orders():
    token = _extract_bearer_token()
    user = auth_service.verify_token(token) if token else None
    if not user:
        return jsonify({"error": "Please sign in to view your orders."}), 401

    orders = order_service.get_user_orders(user["id"])
    return jsonify({"orders": orders}), 200