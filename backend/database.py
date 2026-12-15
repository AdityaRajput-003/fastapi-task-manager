from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from base import Base
from sqlalchemy.orm import sessionmaker
from config import DB_USERNAME, DB_PASSWORD

DATABASE_URL = URL.create(
    drivername="postgresql+psycopg2",
    username=DB_USERNAME,
    password=DB_PASSWORD,
    host="localhost",
    port=5432,
    database="task_manager"
)

engine = create_engine(DATABASE_URL)

# with engine.connect() as connection:
#     result = connection.execute(text("SELECT current_database()"))
#     print(result.scalar())

from models import Task, User


Base.metadata.create_all(bind=engine)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()