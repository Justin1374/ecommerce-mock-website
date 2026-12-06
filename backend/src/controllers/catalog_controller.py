from flask import Blueprint, request, jsonify
from services.catalog_service import CatalogService

catalog_bp = Blueprint("catalog", __name__)
catalog_service = CatalogService()


@catalog_bp.route("/api/products", methods=["GET"])
def list_products():
    params = {
        "categories": request.args.getlist("category"),
        "brands": request.args.getlist("brand"),
        "min_price": request.args.get("min_price"),
        "max_price": request.args.get("max_price"),
        "search": request.args.get("search", ""),
        "sort_by": request.args.get("sort_by", "price_asc"),
    }
    try:
        return jsonify(catalog_service.list_products(params)), 200
    except ValueError as err:
        return jsonify({"error": str(err)}), 400


@catalog_bp.route("/api/products/<item_id>", methods=["GET"])
def get_product(item_id):
    try:
        return jsonify(catalog_service.get_product_detail(item_id)), 200
    except LookupError as err:
        return jsonify({"error": str(err)}), 404