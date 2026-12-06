from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class BaseProductDAO(ABC):
    @abstractmethod
    def get_all(self, filters: Dict[str, Any] | None = None) -> List[dict]:
        pass

    @abstractmethod
    def get_by_id(self, item_id: str) -> Optional[dict]:
        pass

    @abstractmethod
    def create(self, product_data: dict) -> dict:
        pass

    @abstractmethod
    def update(self, item_id: str, updates: dict) -> Optional[dict]:
        pass

    @abstractmethod
    def delete(self, item_id: str) -> bool:
        pass