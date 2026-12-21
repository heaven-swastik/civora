"""Application settings loaded from environment / .env."""
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "dev"
    sqlite_path: str = str(BACKEND_ROOT / "data" / "living_city.sqlite")
    checkpoint_db: str = str(BACKEND_ROOT / "data" / "checkpoints.sqlite")
    seed_data_dir: str = str(BACKEND_ROOT / "data")

    llm_provider: str = "deterministic"  # deterministic | ollama | groq | gemini
    llm_model: str = ""
    llm_timeout_sec: float = 18.0

    groq_api_key: str = ""
    gemini_api_key: str = ""
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:3b"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    default_seed: int = 42
    default_num_agents: int = 500

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
