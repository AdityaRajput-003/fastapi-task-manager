import os
from dotenv import load_dotenv

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")

DB_USERNAME = os.getenv("DB_USERNAME")
DB_PASSWORD = os.getenv("DB_PASSWORD")

if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY is missing")

if not DB_USERNAME or not DB_PASSWORD:
    raise RuntimeError("Database credentials are missing")