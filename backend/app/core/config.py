from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite:///./atendeja_local.db"
    CORS_ORIGINS: list[str] = ["*"]
    GEMINI_API_KEY: str = ""
    WHATSAPP_VERIFY_TOKEN: str = "atendeja_verify_token"
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    PIX_KEY_DEFAULT: str = "contato@atendeja.com.br"
    ADMIN_PASSWORD: str = "atendeja2026"
    SECRET_KEY: str = "atendeja-dev-secret-key-change-in-production"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
