# AI Assessment Monitoring System — User Guide

**GitHub Repository:** https://github.com/KOTA-OMSRIKAR/final_integration_AI_MONITORING

---

## What Is This?

The **AI Assessment Monitoring System** is a full-stack, browser-based assessment platform that delivers a structured technical interview to a candidate while simultaneously monitoring them via AI-powered proctoring — using their own webcam. No third-party software or special hardware required.

---

## ✨ Features

### 🔐 Authentication
- **Register / Login** — Candidates sign up and log in using their email and password.
- **JWT-secured sessions** — All login tokens are JWT-protected via a dedicated Node.js auth server.
- **PostgreSQL-backed accounts** — Account and session data is persisted in a PostgreSQL database.

---

### 📋 Assessment Flow
- **Interview Instructions Screen** — Displays assessment rules before the candidate begins. Must be explicitly acknowledged.
- **Domain Selection** — Candidates choose their technical domain from: AI/ML, Web Development, Data Science, Cybersecurity, Cloud, and more.
- **10-Question Session** — The system delivers exactly 10 domain-specific questions per session.
- **Progressive Difficulty** — Questions automatically escalate from `Very Easy → Easy → Medium → Hard → Advanced → Expert`.
- **Answer Submission** — Candidates type their answers; submissions are stored per question in the database.
- **Success Screen** — After completing all 10 questions, the candidate is redirected to a completion screen.

---

### 📹 Live Camera Dashboard (Google Meet Style)
- **Fullscreen Enforcement** — The assessment locks the browser into fullscreen mode; exiting triggers a violation.
- **Live Camera Feed** — The candidate's webcam stream is displayed in real time during the assessment.
- **Camera / Mic Toggle** — Candidates can mute/unmute their microphone during the assessment.
- **Tab Switch Detection** — Switching browser tabs or minimizing the window counts as a violation.
- **3-Strike Termination** — After 3 cumulative violations, the session is automatically force-terminated and flagged.

---

### 🤖 AI Proctoring Engine (Real-Time)

The heart of the system. The frontend captures a video frame every **800ms** and streams it to the AI backend via WebSocket. The backend runs two AI models simultaneously:

#### YOLOv8 Object Detection
- ✅ Detects **multiple persons** in the frame (e.g., someone helping the candidate).
- ✅ Detects **mobile phones / remote controls** brought into the camera view.
- ✅ Detection is smoothed over time to prevent single-frame flicker false positives.

#### Google MediaPipe Iris Tracking
- ✅ Maps **478 facial landmarks** per frame to precisely locate the candidate's iris.
- ✅ Uses a **Proportional Bounding-Box Ratio** algorithm — fully independent of camera distance or screen resolution.
- ✅ Flags **sustained gaze deviations** (looking sharply left/right/up/down) held for over **5 continuous seconds**.
- ✅ Vertical tolerance is wider (10%–90%) to forgive natural laptop-webcam angle differences.
- ✅ A **15-second global cooldown** prevents successive false re-triggers after a single violation fires.

#### Violation Reporting
All violations are categorized and persisted to PostgreSQL with timestamps:
| Violation Type | Trigger |
|---|---|
| `NO_FACE_DETECTED` | Candidate's face leaves the camera frame for > 5s |
| `EYE_GAZE_VIOLATION` | Sustained iris deviation beyond threshold for > 5s |
| `PHONE_DETECTED` | Mobile phone visible in camera with ≥ 3% YOLO confidence |
| `MULTIPLE_PERSONS` | More than 1 person detected in the frame |
| `TAB_SWITCH` | Candidate switches browser tab or minimizes window |

---

### 📊 Session Audit Trail
Every session produces a complete database record including:
- Session start / end timestamps
- Session status (`COMPLETED`, `TERMINATED_BY_SYSTEM`)
- All violations with event type, timestamp, and severity
- All submitted question-answer pairs
- Cumulative risk score

---

## 🚀 How to Run

### Prerequisites

| Tool | Version |
|---|---|
| Python | 3.11 |
| Node.js | 18+ |
| npm | 9+ |
| PostgreSQL | 14+ |

### Step 1 — Clone the Repository
```cmd
git clone https://github.com/KOTA-OMSRIKAR/final_integration_AI_MONITORING.git
cd final_integration_AI_MONITORING
```

### Step 2 — Install Python Dependencies
```cmd
pip install -r requirements.txt
```

### Step 3 — Install Frontend Dependencies
```cmd
cd frontend-UI-Ai-and-Interview-assessment--master\frontend-UI-Ai-and-Interview-assessment--master
npm install
cd ..\..\..
```

### Step 4 — Install Auth Server Dependencies
```cmd
cd frontend-UI-Ai-and-Interview-assessment--master\frontend-UI-Ai-and-Interview-assessment--master\server
npm install
cd ..\..\..
```

### Step 5 — Configure Database
Create a `.env` file in the `server/` directory:
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=interview_db
DB_USER=postgres
DB_PASSWORD=your_password
JWT_SECRET=your_jwt_secret
```

### Step 6 — Download AI Model Files
The models are excluded from Git due to file size. Download and place them manually:

| File | Path | Download |
|---|---|---|
| `yolov8n.pt` | `System_Integration/System_Integration/` | [Ultralytics YOLOv8](https://github.com/ultralytics/assets/releases) |
| `face_landmarker.task` | `System_Integration/System_Integration/` | [MediaPipe Models](https://developers.google.com/mediapipe/solutions/vision/face_landmarker) |

> **Note:** The system runs in YOLO-only mode if `face_landmarker.task` is missing (person/phone detection still works; iris tracking is disabled).

### Step 7 — Run Everything

**Option A — One Command (Recommended):**
```cmd
set TF_ENABLE_ONEDNN_OPTS=0
python run_full_stack.py
```

**Option B — Manual (3 Terminals):**
```cmd
# Terminal 1 — Auth Server (Port 5000)
cd frontend-UI-Ai-and-Interview-assessment--master\frontend-UI-Ai-and-Interview-assessment--master\server
npm run dev

# Terminal 2 — AI Backend (Port 8000)
set TF_ENABLE_ONEDNN_OPTS=0
cd Integration_Final
uvicorn orchestrator:app --host 0.0.0.0 --port 8000

# Terminal 3 — Frontend (Port 5173)
cd frontend-UI-Ai-and-Interview-assessment--master\frontend-UI-Ai-and-Interview-assessment--master
npm run dev
```

### Step 8 — Open the App
Navigate to **http://localhost:5173** in your browser.

---

## 🛑 How to Stop

Press **Ctrl+C** in the terminal running `run_full_stack.py`. It will cleanly shut down all 3 services.

---

## ⚠️ Known Limitations

| Limitation | Details |
|---|---|
| No GPU required | YOLO runs on CPU; inference is ~80–120ms per frame |
| Whisper STT (voice answers) | Optional module — requires `faster-whisper` and `sounddevice` to be installed |
| LLM Evaluation | Currently uses a mock evaluator returning a fixed score; GPT-4 integration is planned |
| `face_landmarker.task` | Must be downloaded separately; eye tracking is disabled without it |

---

## 📁 Repository Structure

```
final_integration_AI_MONITORING/
├── run_full_stack.py                  ← One-command launcher
├── requirements.txt                   ← Python dependencies
├── Integration_Final/
│   └── orchestrator.py                ← FastAPI AI Backend (Port 8000)
├── System_Integration/
│   └── System_Integration/
│       └── integrated_proctor.py      ← YOLOv8 + MediaPipe proctoring engine
├── Database-Integration.../
│   └── database_integration.py        ← SQLAlchemy DB models
└── frontend-UI-Ai-and-Interview.../
    ├── server/                         ← Node.js Auth Server (Port 5000)
    └── src/
        ├── App.tsx                     ← Root router
        ├── components/
        │   ├── InterviewDashboard.tsx  ← Camera + WebSocket + violations UI
        │   └── Auth.tsx                ← Login / Register
        └── assessment/
            ├── DomainSelection.tsx     ← Domain picker
            └── QuestionPage.tsx        ← Question + answer UI
```

---

*For implementation details and system design, see `project_documentation.md`.*
