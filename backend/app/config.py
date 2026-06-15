from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings


BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings(BaseSettings):
    app_name: str = "AdNova"
    app_env: str = "local"
    frontend_origin: str = "http://localhost:5173"
    ai_provider: str = Field(default="mock")
    data_dir: Path = BASE_DIR / "app" / "data"


@lru_cache
def get_settings() -> Settings:
    return Settings()

