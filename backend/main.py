
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional
from groq import Groq
import motor.motor_asyncio
from datetime import datetime
import os
import uuid
import json
import hashlib

app = FastAPI(title="CodeExplainer API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB connection
MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
mongo_client = motor.motor_asyncio.AsyncIOMotorClient(MONGO_URL)
db = mongo_client["codeexplainer"]
history_collection = db["history"]
users_collection = db["users"]

# Groq client (FREE)
groq_client = Groq(api_key=os.getenv("GROQ_API_KEY", ""))

SUPPORTED_LANGUAGES = ["c", "c++", "java", "python", "javascript"]

# ===== MODELS =====
class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str

class LoginRequest(BaseModel):
    email: str
    password: str

class CodeRequest(BaseModel):
    code: str
    language: str
    user_id: str

class DeleteHistoryRequest(BaseModel):
    user_id: str
    history_id: Optional[str] = None

class ExplainResponse(BaseModel):
    explanation: str
    errors: list
    corrected_code: Optional[str]
    history_id: str

# ===== HELPER =====
def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

# ===== AUTH ROUTES =====
@app.post("/api/auth/register")
async def register(request: RegisterRequest):
    # Check if email already exists
    existing = await users_collection.find_one({"email": request.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered. Please login.")

    if len(request.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    if not request.name.strip():
        raise HTTPException(status_code=400, detail="Name is required.")

    user_id = str(uuid.uuid4())
    user_doc = {
        "_id": user_id,
        "name": request.name.strip(),
        "email": request.email.lower().strip(),
        "password": hash_password(request.password),
        "created_at": datetime.utcnow().isoformat()
    }
    await users_collection.insert_one(user_doc)

    return {
        "message": "Account created successfully!",
        "user_id": user_id,
        "name": request.name.strip(),
        "email": request.email.lower().strip()
    }

@app.post("/api/auth/login")
async def login(request: LoginRequest):
    user = await users_collection.find_one({
        "email": request.email.lower().strip(),
        "password": hash_password(request.password)
    })

    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    return {
        "message": "Login successful!",
        "user_id": user["_id"],
        "name": user["name"],
        "email": user["email"]
    }

# ===== MAIN ROUTES =====
@app.get("/")
async def root():
    return FileResponse("../frontend/login.html")

@app.get("/api/health")
async def health():
    return {"status": "ok", "message": "CodeExplainer API running with Groq (Free)"}

@app.get("/api/languages")
async def get_languages():
    return {"languages": SUPPORTED_LANGUAGES}

@app.post("/api/explain", response_model=ExplainResponse)
async def explain_code(request: CodeRequest):
    lang = request.language.lower().strip()
    if lang not in SUPPORTED_LANGUAGES:
        raise HTTPException(
            status_code=400,
            detail=f"Language '{request.language}' not supported."
        )

    prompt = f"""You are an expert code explainer and debugger. Analyze the following {request.language} code.

TASK:
1. Explain the code LINE BY LINE. For each line, mention the line number and what it does.
2. Detect any errors. For each error mention line number, type, description, fix.
3. If errors exist, provide the corrected code.

CODE:
```{request.language}
{request.code}
```

Respond STRICTLY in this JSON format only (no markdown, no backticks):
{{
  "line_by_line": [
    {{"line": 1, "code": "actual code", "explanation": "what it does"}}
  ],
  "errors": [
    {{"line": 1, "type": "SyntaxError", "description": "error description", "fix": "how to fix"}}
  ],
  "has_errors": true,
  "corrected_code": "full corrected code or null",
  "summary": "brief summary of what the code does"
}}"""

    try:
        chat_completion = groq_client.chat.completions.create(
            messages=[
                {
                    "role": "system",
                    "content": "You are a code analysis expert. Always respond with valid JSON only. No markdown, no backticks, no extra text."
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            model="llama-3.1-8b-instant",
            temperature=0.1,
            max_tokens=4000,
        )

        raw = chat_completion.choices[0].message.content.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        raw = raw.strip().rstrip("```").strip()

        result = json.loads(raw)

        explanation_parts = [f"<strong>📋 Summary:</strong> {result.get('summary', '')}<br><br>"]
        explanation_parts.append("<strong>📝 Line-by-Line Explanation:</strong><br>")
        for item in result.get("line_by_line", []):
            explanation_parts.append(
                f'<div class="line-explain"><span class="line-num">Line {item["line"]}</span> '
                f'<code class="inline-code">{item["code"]}</code><br>'
                f'<span class="line-desc">→ {item["explanation"]}</span></div>'
            )

        explanation = "".join(explanation_parts)
        errors = result.get("errors", [])
        corrected_code = result.get("corrected_code")
        if corrected_code == "null":
            corrected_code = None

        history_id = str(uuid.uuid4())
        history_doc = {
            "_id": history_id,
            "user_id": request.user_id,
            "language": request.language,
            "code": request.code,
            "explanation": explanation,
            "errors": errors,
            "corrected_code": corrected_code,
            "has_errors": result.get("has_errors", False),
            "summary": result.get("summary", ""),
            "created_at": datetime.utcnow().isoformat()
        }
        await history_collection.insert_one(history_doc)

        return ExplainResponse(
            explanation=explanation,
            errors=errors,
            corrected_code=corrected_code,
            history_id=history_id
        )

    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse AI response: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/history/{user_id}")
async def get_history(user_id: str):
    cursor = history_collection.find(
        {"user_id": user_id},
        {"_id": 1, "language": 1, "code": 1, "summary": 1, "has_errors": 1, "created_at": 1}
    ).sort("created_at", -1).limit(50)

    history = []
    async for doc in cursor:
        history.append({
            "id": doc["_id"],
            "language": doc.get("language"),
            "code_preview": doc.get("code", "")[:100] + "..." if len(doc.get("code", "")) > 100 else doc.get("code", ""),
            "summary": doc.get("summary", ""),
            "has_errors": doc.get("has_errors", False),
            "created_at": doc.get("created_at")
        })

    return {"history": history}


@app.get("/api/history/{user_id}/{history_id}")
async def get_history_item(user_id: str, history_id: str):
    doc = await history_collection.find_one({"_id": history_id, "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="History item not found")
    doc["id"] = doc.pop("_id")
    return doc


@app.delete("/api/history")
async def delete_history(request: DeleteHistoryRequest):
    if request.history_id:
        result = await history_collection.delete_one(
            {"_id": request.history_id, "user_id": request.user_id}
        )
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="History item not found")
        return {"message": "History item deleted"}
    else:
        result = await history_collection.delete_many({"user_id": request.user_id})
        return {"message": f"Deleted {result.deleted_count} history items"}


# Mount static files
app.mount("/static", StaticFiles(directory="../frontend/static"), name="static")

@app.get("/{full_path:path}")
async def serve_frontend(full_path: str):
    # Serve login page for auth routes
    if full_path in ["login", "login.html"]:
        return FileResponse("../frontend/login.html")
    return FileResponse("../frontend/index.html")
