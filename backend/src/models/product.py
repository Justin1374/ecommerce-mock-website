from dataclasses import dataclass, asdict


@dataclass
class Product:
    item_id: str
    name: str
    description: str
    category: str
    brand: str
    price: float
    quantity: int
    image_url: str = "resources/images/productImg/blueHoodie.png"

    def to_dict(self, low_stock_threshold: int = 5) -> dict:
        data = asdict(self)
        data["price"] = round(float(self.price), 2)
        data["in_stock"] = self.quantity > 0
        data["low_stock"] = 0 < self.quantity <= low_stock_threshold
        data["stock_label"] = (
            "Out of Stock" if self.quantity == 0
            else "Almost Gone!" if self.quantity <= low_stock_threshold
            else "In Stock"
        )
        return data