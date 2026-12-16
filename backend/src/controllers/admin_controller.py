import os
import uuid
import requests
from flask import Blueprint, request, jsonify
# from werkzeug.utils import secure_filename

from controllers.auth_controller import _extract_bearer_token, auth_service
from services.admin_service import AdminService

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")
admin_service = AdminService()

ALLOWED_IMAGE_TYPES = {
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "gif": "image/gif",
    "webp": "image/webp",
}


def _require_admin():
    token = _extract_bearer_token()
    user = auth_service.verify_token(token) if token else None
    if not user:
        return None, (jsonify({"error": "Please sign in as an administrator."}), 401)
    if (user.get("role") or "").lower() != "admin":
        return None, (jsonify({"error": "Administrator privileges required."}), 403)
    return user, None


# ---------- Dashboard ----------

@admin_bp.get("/dashboard")
def get_dashboard():
    _, err = _require_admin()
    if err:
        return err
    return jsonify(admin_service.get_dashboard_summary()), 200


# ---------- Sales History ----------

@admin_bp.get("/sales")
def list_sales():
    _, err = _require_admin()
    if err:
        return err

    result = admin_service.get_sales_history(
        customer_query=request.args.get("customer", ""),
        product_query=request.args.get("product", ""),
        date_range=request.args.get("range", "6m"),
        start_date=request.args.get("start_date", ""),
        end_date=request.args.get("end_date", ""),
    )
    return jsonify(result), 200


@admin_bp.patch("/sales/<int:order_id>/status")
def update_sale_status(order_id: int):
    _, err = _require_admin()
    if err:
        return err

    body = request.get_json(silent=True) or {}
    try:
        order = admin_service.update_order_status(order_id, body.get("status", ""))
        return jsonify({"order": order}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 404


# ---------- Inventory & Image Uploads ----------

def _upload_to_supabase_storage(file_storage) -> str:
    filename = file_storage.filename or ""
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ALLOWED_IMAGE_TYPES:
        raise ValueError("Unsupported file type. Use PNG, JPG, GIF, or WebP.")

    supabase_url = (os.getenv("SUPABASE_URL") or "").rstrip("/")
    service_key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_KEY")
        or ""
    )
    bucket = os.getenv("SUPABASE_STORAGE_BUCKET", "product-images")

    if not supabase_url or not service_key:
        raise RuntimeError("Server is missing SUPABASE_URL or SUPABASE_KEY.")

    file_bytes = file_storage.read()
    if not file_bytes:
        raise ValueError("Uploaded image file is empty.")

    object_name = f"{uuid.uuid4().hex}.{ext}"
    upload_endpoint = f"{supabase_url}/storage/v1/object/{bucket}/{object_name}"

    resp = requests.post(
        upload_endpoint,
        headers={
            "Authorization": f"Bearer {service_key}",
            "apikey": service_key,
            "Content-Type": ALLOWED_IMAGE_TYPES[ext],
            "x-upsert": "true",
        },
        data=file_bytes,
        timeout=15,
    )

    if not resp.ok:
        detail = resp.text
        try:
            payload = resp.json()
            detail = payload.get("message") or payload.get("error") or detail
        except Exception:
            pass
        raise RuntimeError(f"Supabase Storage upload failed ({resp.status_code}): {detail}")

    return f"{supabase_url}/storage/v1/object/public/{bucket}/{object_name}"

def _find_product_image_url(item_id: str) -> str:
    try:
        if hasattr(admin_service, "get_product"):
            prod = admin_service.get_product(item_id) or {}
            return prod.get("image_url") or prod.get("image") or prod.get("imageUrl") or ""

        inv = admin_service.get_inventory()
        if isinstance(inv, list):
            items = inv
        elif isinstance(inv, dict):
            items = (
                inv.get("products")
                or inv.get("items")
                or inv.get("inventory")
                or inv.get("data")
                or []
            )
        else:
            items = []

        target = str(item_id).strip()
        for item in items:
            candidates = [
                item.get("id"),
                item.get("item_id"),
                item.get("product_id"),
                item.get("sku"),
            ]
            if any(str(c).strip() == target for c in candidates if c is not None):
                return (
                    item.get("image_url")
                    or item.get("image")
                    or item.get("imageUrl")
                    or ""
                )
    except Exception as exc:
        print(f"[Storage Cleanup] Failed to look up product {item_id}: {exc}")
    return ""


def _delete_from_supabase_storage(image_url: str) -> None:
    if not image_url:
        print("[Storage Cleanup] Skipped: no image_url found for product.")
        return

    supabase_url = (os.getenv("SUPABASE_URL") or "").rstrip("/")
    service_key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_KEY")
        or ""
    )
    bucket = os.getenv("SUPABASE_STORAGE_BUCKET", "product-images")

    if not supabase_url or not service_key:
        print("[Storage Cleanup] Skipped: missing SUPABASE_URL or SUPABASE_KEY.")
        return

    public_prefix = f"{supabase_url}/storage/v1/object/public/{bucket}/"
    if not image_url.startswith(public_prefix):
        print(f"[Storage Cleanup] Skipped non-bucket URL: {image_url}")
        return

    object_name = image_url[len(public_prefix):].split("?", 1)[0]
    if not object_name:
        return

    delete_endpoint = f"{supabase_url}/storage/v1/object/{bucket}/{object_name}"
    try:
        resp = requests.delete(
            delete_endpoint,
            headers={
                "Authorization": f"Bearer {service_key}",
                "apikey": service_key,
            },
            timeout=15,
        )
        if not resp.ok:
            print(f"[Storage Cleanup] Supabase returned {resp.status_code}: {resp.text}")
        else:
            print(f"[Storage Cleanup] Deleted {object_name} from {bucket}.")
    except Exception as exc:
        print(f"[Storage Cleanup] Request error: {exc}")


@admin_bp.post("/upload")
def upload_product_image():
    _, err = _require_admin()
    if err:
        return err

    file = request.files.get("image")
    if not file or not file.filename:
        return jsonify({"error": "No image file provided."}), 400

    try:
        image_url = _upload_to_supabase_storage(file)
        return jsonify({"image_url": image_url}), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@admin_bp.get("/inventory")
def list_inventory():
    _, err = _require_admin()
    if err:
        return err

    result = admin_service.get_inventory(
        search=request.args.get("search", ""),
        category=request.args.get("category", ""),
    )
    return jsonify(result), 200


@admin_bp.post("/inventory")
def create_inventory_item():
    _, err = _require_admin()
    if err:
        return err

    body = request.get_json(silent=True) or {}
    try:
        product = admin_service.create_product(body)
        return jsonify({"product": product}), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 409


@admin_bp.patch("/inventory/<item_id>")
def update_inventory_item(item_id: str):
    _, err = _require_admin()
    if err:
        return err

    body = request.get_json(silent=True) or {}
    old_image_url = _find_product_image_url(item_id)

    try:
        product = admin_service.update_product(item_id, body)
        new_image_url = (product or {}).get("image_url") or ""
        if old_image_url and old_image_url != new_image_url:
            _delete_from_supabase_storage(old_image_url)
        return jsonify({"product": product}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 404


@admin_bp.delete("/inventory/<item_id>")
def delete_inventory_item(item_id: str):
    _, err = _require_admin()
    if err:
        return err

    old_image_url = _find_product_image_url(item_id)

    try:
        admin_service.delete_product(item_id)
        _delete_from_supabase_storage(old_image_url)
        return jsonify({"deleted": True}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 409
    except LookupError as e:
        return jsonify({"error": str(e)}), 404


# ---------- Customer Accounts ----------

@admin_bp.get("/users")
def list_users():
    _, err = _require_admin()
    if err:
        return err
    return jsonify(admin_service.get_customers()), 200


@admin_bp.get("/users/<user_id>")
def get_user_detail(user_id: str):
    _, err = _require_admin()
    if err:
        return err

    try:
        return jsonify(admin_service.get_customer_detail(user_id)), 200
    except LookupError as e:
        return jsonify({"error": str(e)}), 404


@admin_bp.patch("/users/<user_id>")
def update_user(user_id: str):
    _, err = _require_admin()
    if err:
        return err

    body = request.get_json(silent=True) or {}
    try:
        user = admin_service.update_customer(user_id, body)
        return jsonify({"user": user}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 409


@admin_bp.delete("/users/<user_id>")
def delete_user(user_id: str):
    admin_user, err = _require_admin()
    if err:
        return err

    try:
        admin_service.delete_customer(user_id, admin_user["id"])
        return jsonify({"deleted": True}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except LookupError as e:
        return jsonify({"error": str(e)}), 404