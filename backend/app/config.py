from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_SECRET_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "local"
    database_url: str = ""
    migration_database_url: str = ""
    test_database_url: str = ""
    google_client_id: str = ""
    session_secret: str = ""
    contact_text: str = "Contact us to get access."
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = ""
    cron_secret: str = ""

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def push_enabled(self) -> bool:
        return bool(self.vapid_public_key and self.vapid_private_key and self.vapid_subject)

    @model_validator(mode="after")
    def check_production_secret(self) -> "Settings":
        if self.is_production and len(self.session_secret) < MIN_SECRET_LENGTH:
            raise ValueError(f"SESSION_SECRET must be at least {MIN_SECRET_LENGTH} characters in production")
        if self.is_production and self.cron_secret and len(self.cron_secret) < MIN_SECRET_LENGTH:
            raise ValueError(f"CRON_SECRET must be at least {MIN_SECRET_LENGTH} characters in production")
        return self


settings = Settings()
