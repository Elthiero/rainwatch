"""
This module contains the configuration settings for the application. 
It uses Pydantic's BaseSettings to load environment variables from a 
.env file and provides default values for certain settings. The settings 
include secret keys, database URLs, Redis URLs, token expiration times, 
and the application environment.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    secret_key: str  # Required: app refuses to start without it
    database_url: str = ""
    redis_url: str = "redis://localhost:6379/0"
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    environment: str = "dev"
    allowed_origins: list[str] = ["http://localhost:3000"]
    admin_email: str | None = None
    admin_password: str | None = None


settings = Settings()