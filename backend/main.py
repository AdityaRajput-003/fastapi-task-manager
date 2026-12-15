from fastapi import FastAPI
from pydantic import BaseModel, Field, ConfigDict
from fastapi import HTTPException
from fastapi import FastAPI, status
from fastapi import Depends
from sqlalchemy.orm import Session
from database import get_db
from models import Task as DBTask
from schemas import UserCreate, UserResponse, UserLogin
from models import User
from security import hash_password, verify_password
from security import create_access_token, get_current_user
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()
origins = [
    "http://localhost:5173"
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

users = [
            {"id": 1, "name": "Aditya"},
            {"id": 2, "name": "Aniket"},
            {"id": 3, "name": "Anunay"}
]

@app.get("/")
def home():
    return {"message": "Hello! FastAPI!!"}

@app.get("/about")
def about():
    return {"message": "This is an about page"}

@app.get("/users")
def get_users():
    return users

@app.get("/contacts")
def get_contacts():
    return [
        {"email": "testexample@.com"},
        {"phone": "1234567890"}
    ]

@app.get("/users/search")
def search_users(name: str = None):

    if name is None:
        return users

    for user in users:
        if user["name"] == name:
            return user

    return {"message": "user not found"}

@app.get("/users/filter")
def get_min_id(min_id: int = None):

    if min_id is None:
        return users

    filter_user = []

    for user in users:
        if user["id"] >= min_id:
            filter_user.append(user)

    if len(filter_user) == 0:
        return {"message": "user not found"}
    
    return filter_user

   

@app.get("/users/{user_id}")
def get_user(user_id: int):
    #return {"user_id": user_id}

    for user in users:
        if user["id"] == user_id:
            return user

    return {"message": "user not found"}

@app.get("/users/{user_id}/name")
def get_user_name(user_id: int):
    for user in users:
        if user["id"] == user_id:
            return {"name": user["name"]}

    return {"message": "User not found"}

class TaskCreate(BaseModel):
    title: str = Field(min_length = 3, max_length = 100)
    description: str = Field(max_length = 500)
    completed: bool

class Task(BaseModel):
    id: int
    title: str
    description: str
    completed: bool

#tasks = []

@app.post("/tasks", status_code = status.HTTP_201_CREATED)
def create_task(task: TaskCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    #task_id = len(tasks)+1

    db_task = DBTask(
    title=task.title,
    description=task.description,
    completed=task.completed, 
    owner_id = current_user.id
)
    try:
        db.add(db_task)
        db.commit()
        db.refresh(db_task)

    except Exception as e:
        db.rollback()
        print(e)
        raise
    
    return db_task

@app.get("/tasks")
def get_tasks(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):

    
    response = db.query(DBTask).filter(DBTask.owner_id == current_user.id).all()
    

    return response

class TaskResponse(BaseModel):   # hum user ko sara information retrireve karne nhi dena chahte sirf id title aur completed get hoga

    id: int 
    title: str
    description: str
    completed: bool

    #model_config = ConfigDict(from_attributes=True)

@app.get("/tasks/{task_id}",response_model = TaskResponse)
def get_task(task_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):

   response = db.query(DBTask).filter(DBTask.id == task_id , DBTask.owner_id == current_user.id).first()

   #print(type(response))  ye bas check karne ke liye tha ki SQLAchemy object create ho rha hai ya nhi

   if response is None:
        raise HTTPException(
             status_code = 404,
             detail = "task not found"
           )
   else:
        return response

class TaskUpdate(BaseModel):
    title: str
    description: str
    completed: bool

@app.put("/tasks/{task_id}", response_model = TaskResponse)
def put_task(task_id: int, updated_task: TaskUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):

    response = db.query(DBTask).filter(DBTask.id == task_id, DBTask.owner_id == current_user.id).first()

    if response is None:  
        raise HTTPException(
                status_code = 404,
                detail = "Task not found"
            )

    
    response.title=updated_task.title
    response.description=updated_task.description
    response.completed=updated_task.completed
    

    db.commit()
    db.refresh(response)

    return response
    

class TaskPatch(BaseModel):
    title: str | None = None
    description: str | None = None
    completed: bool | None = None

@app.patch("/tasks/{task_id}", response_model=TaskResponse)
def patch_task(task_id: int, updated_task: TaskPatch, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):

    response = db.query(DBTask).filter(DBTask.id == task_id, DBTask.owner_id == current_user.id).first()

    if response is None:
        raise HTTPException(
            status_code = 404,
            detail = "Task Not found"
        )
    if updated_task.title is not None:
        response.title = updated_task.title
    if updated_task.completed is not None:
        response.completed = updated_task.completed
    if updated_task.description is not None:
        response.description = updated_task.description

    db.commit()
    db.refresh(response)

    return response


@app.delete("/tasks/{task_id}")
def delete_task(task_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):

    response = db.query(DBTask).filter(DBTask.id == task_id, DBTask.owner_id == current_user.id).first()

    if response is None:
        raise HTTPException(
                status_code = 404,
                detail = "Task Not found"
            )

    db.delete(response)
    db.commit()
    

    return {"message": "Successful deletion"}


@app.post("/auth/register", response_model=UserResponse, status_code=201)
def register_user(user: UserCreate, db: Session = Depends(get_db)):

    existing_user = db.query(User).filter(User.email == user.email).first()

    if existing_user:
        raise HTTPException(
        status_code=409,
        detail="Email already registered"
    )

    hashed_password = hash_password(user.password)

    db_user = User(
        email = user.email,
        hashed_password = hashed_password 
    )

    try:
       db.add(db_user)
       db.commit()
       db.refresh(db_user)
    except Exception:
       db.rollback()
       raise

    return db_user


@app.post("/auth/login")
def login_user(user: UserLogin, db: Session = Depends(get_db)):
    existing_email = db.query(User).filter(User.email == user.email).first()

    if existing_email is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or pasword"
        )

    stored_hash_password = existing_email.hashed_password

    is_password_valid = verify_password(user.password,stored_hash_password)

    if is_password_valid is False:
        raise HTTPException(
            status_code = 401,
            detail = "Invalid email or password"
        )

    access_token = create_access_token(
    {"sub": str(existing_email.id)}
)

    return {
      "access_token": access_token,
      "token_type": "bearer"
   }

@app.get("/auth/me", response_model=UserResponse)
def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user
    

    