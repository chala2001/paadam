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

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @model_validator(mode="after")
    def check_production_secret(self) -> "Settings":
        if self.is_production and len(self.session_secret) < MIN_SECRET_LENGTH:
            raise ValueError(f"SESSION_SECRET must be at least {MIN_SECRET_LENGTH} characters in production")
        return self


settings = Settings()
