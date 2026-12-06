from flask import Blueprint, request, jsonify
from services.auth_service import AuthService

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
auth_service = AuthService()

def _extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    return auth_header.removeprefix("Bearer ").strip()

@auth_bp.post("/register")
def register():
    body = request.get_json(silent=True) or {}
    try:
        result = auth_service.register(
            first_name=body.get("first_name", ""),
            last_name=body.get("last_name", ""),
            email=body.get("email", ""),
            password=body.get("password", ""),
        )
        return jsonify(result), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 409


@auth_bp.post("/login")
def login():
    body = request.get_json(silent=True) or {}
    try:
        result = auth_service.login(
            email=body.get("email", ""),
            password=body.get("password", ""),
        )
        return jsonify(result), 200
    except PermissionError as e:
        return jsonify({"error": str(e)}), 401


@auth_bp.get("/me")
def me():
    token = _extract_bearer_token()
    user = auth_service.verify_token(token) if token else None
    if not user:
        return jsonify({"error": "Token expired or invalid"}), 401

    return jsonify({"user": user}), 200

@auth_bp.patch("/me")
def update_me():
    token = _extract_bearer_token()
    user = auth_service.verify_token(token) if token else None
    if not user:
        return jsonify({"error": "Token expired or invalid"}), 401

    body = request.get_json(silent=True) or {}
    try:
        updated_user = auth_service.update_profile(user["id"], body)
        return jsonify({"user": updated_user}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 409