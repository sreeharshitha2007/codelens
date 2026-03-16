# 🔬 CodeLens — AI Code Explainer

A full-stack web app that explains your code **line by line** using Claude AI. Detects errors, shows which line they're on, and provides corrected code.

---

## 🛠️ Tech Stack

| Layer     | Technology                  |
|-----------|-----------------------------|
| Frontend  | HTML5, CSS3, JavaScript     |
| Backend   | Python + FastAPI            |
| Database  | MongoDB (via Motor async)   |
| AI        | Anthropic Claude API        |

---

## 📁 Project Structure

```
codeexplainer/
├── backend/
│   ├── main.py              ← FastAPI app
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── index.html
    └── static/
        ├── css/style.css
        └── js/app.js
```

---

## ⚙️ Setup Instructions

### 1. Prerequisites
- Python 3.10+
- MongoDB running locally (or MongoDB Atlas)
- Anthropic API key → https://console.anthropic.com

### 2. Clone / unzip the project

### 3. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Create .env file
cp .env.example .env
# Edit .env and add your keys:
#   ANTHROPIC_API_KEY=sk-ant-...
#   MONGO_URL=mongodb://localhost:27017
```

### 4. Start MongoDB

```bash
# macOS/Linux
mongod --dbpath /data/db

# Or use MongoDB Atlas (cloud) — just set MONGO_URL in .env
```

### 5. Run the Backend

```bash
cd backend
uvicorn main:app --reload --port 8000
```

Backend runs at: http://localhost:8000

### 6. Open Frontend

The FastAPI server serves the frontend automatically.
Just open: **http://localhost:8000**

---

## 🌐 API Endpoints

| Method | Endpoint                          | Description              |
|--------|-----------------------------------|--------------------------|
| GET    | `/api/health`                     | Health check             |
| GET    | `/api/languages`                  | List supported languages |
| POST   | `/api/explain`                    | Explain & analyze code   |
| GET    | `/api/history/{user_id}`          | Get user history         |
| GET    | `/api/history/{user_id}/{id}`     | Get single history item  |
| DELETE | `/api/history`                    | Delete history           |

---

## 📝 POST /api/explain — Request Body

```json
{
  "code": "print('Hello World')",
  "language": "python",
  "user_id": "user_abc123"
}
```

---

## ✅ Supported Languages

- C
- C++
- Java
- Python
- JavaScript

---

## 💡 Features

- ✅ Line-by-line code explanation
- ✅ Error detection with line numbers
- ✅ Auto-corrected code
- ✅ Per-user history with MongoDB
- ✅ Delete individual or all history
- ✅ Dark futuristic UI
- ✅ Fully responsive

---

## 🔒 Environment Variables

```env
ANTHROPIC_API_KEY=your_key_here
MONGO_URL=mongodb://localhost:27017
```
