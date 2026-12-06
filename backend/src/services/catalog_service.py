from config import Config
from dao.dao_factory import DAOFactory
from models.product import Product


class CatalogService:
    def __init__(self):
        self.product_dao = DAOFactory.get_product_dao()

    def _serialize(self, row: dict) -> dict:
        product = Product(
            item_id=row["item_id"],
            name=row["name"],
            description=row.get("description", ""),
            category=row["category"],
            brand=row["brand"],
            price=float(row["price"]),
            quantity=int(row["quantity"]),
            image_url=row.get("image_url", "resources/images/productImg/blueHoodie.png"),
        )
        return product.to_dict(Config.LOW_STOCK_THRESHOLD)

    def list_products(self, query_params: dict) -> dict:
        filters = {
            "categories": [c for c in query_params.get("categories", []) if c],
            "brands": [b for b in query_params.get("brands", []) if b],
            "search": query_params.get("search", ""),
            "sort_by": query_params.get("sort_by", "price_asc"),
        }
        if query_params.get("min_price") not in (None, ""):
            filters["min_price"] = float(query_params["min_price"])
        if query_params.get("max_price") not in (None, ""):
            filters["max_price"] = float(query_params["max_price"])

        rows = self.product_dao.get_all(filters)
        all_rows = self.product_dao.get_all()

        return {
            "products": [self._serialize(r) for r in rows],
            "count": len(rows),
            "facets": {
                "categories": sorted({r["category"] for r in all_rows}),
                "brands": sorted({r["brand"] for r in all_rows}),
            },
        }

    def get_product_detail(self, item_id: str) -> dict:
        row = self.product_dao.get_by_id(item_id)
        if not row:
            raise LookupError(f"Product '{item_id}' not found.")
        return self._serialize(row)