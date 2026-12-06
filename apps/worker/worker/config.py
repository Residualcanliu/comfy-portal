"""Worker 配置（环境变量 / .env）。"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # Neon pooled DSN（sslmode=require）
    database_url: str = ""
    comfyui_url: str = "http://127.0.0.1:8188"

    # Cloudflare R2（S3 兼容）
    r2_endpoint: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket: str = "comfyportal-artifacts"
    r2_public_base_url: str = ""

    worker_id: str = "local-4090"
    poll_interval: float = 2.0
    lease_minutes: int = 30
    max_attempts: int = 2


settings = Settings()
