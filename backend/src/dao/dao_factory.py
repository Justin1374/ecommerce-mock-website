from config import Config
from dao.product_dao import SupabaseProductDAO


class DAOFactory:
    """Factory that creates DAO instances based on Config.DATA_SOURCE."""

    @staticmethod
    def get_product_dao():
        if Config.DATA_SOURCE == "supabase":
            return SupabaseProductDAO()
        raise ValueError(f"Unsupported DATA_SOURCE: {Config.DATA_SOURCE}")