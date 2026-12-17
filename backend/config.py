from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    llm_provider: str = "groq"
    groq_api_key: str = ""
    groq_model: str = ""
    groq_fallback_models: str = ""            # comma-separated backups, used when GROQ_MODEL's daily limit runs out
    ollama_host: str = "http://localhost:11434"
    ollama_model: str = ""
    search_providers: str = "tavily,serper"   # tried in order; unconfigured ones are skipped
    tavily_api_key: str = ""
    serper_api_key: str = ""
    app_db_url: str = "sqlite:///./founderpilot.db"   # or a Postgres URL, e.g. from Neon
    checkpoint_db: str = "./checkpoints.db"            # a SQLite file path, or a Postgres URL
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"   # comma-separated frontend origins
    access_password: str = ""                          # when set, every API call must send it in X-Access-Key

def get_settings() -> Settings:
    return Settings()
