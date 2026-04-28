import subprocess
import time
import os
import sys
import threading

# --- CONFIG ---
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend-UI-Ai-and-Interview-assessment--master", "frontend-UI-Ai-and-Interview-assessment--master")
BACKEND_DIR = os.path.join(BASE_DIR, "Integration_Final")
AUTH_SERVER_DIR = os.path.join(FRONTEND_DIR, "server")

PORTS_TO_CLEAR = [5000, 8000, 5173]

def free_port(port):
    """Kill any process using the given port."""
    try:
        result = subprocess.run(
            f"netstat -ano | findstr :{port}",
            shell=True, capture_output=True, text=True, timeout=5
        )
        killed = set()
        for line in result.stdout.splitlines():
            parts = line.strip().split()
            if len(parts) >= 5 and parts[-1].isdigit() and parts[1].split(':')[-1] == str(port):
                pid = parts[-1]
                if pid not in killed and pid != '0':
                    subprocess.run(f"taskkill /F /PID {pid}",
                                   shell=True, stderr=subprocess.DEVNULL,
                                   stdout=subprocess.DEVNULL)
                    killed.add(pid)
    except Exception as e:
        pass  # Port already free — safe to ignore

def log_watcher(proc, prefix):
    for line in iter(proc.stdout.readline, b''):
        try:
            text = line.decode('utf-8', errors='replace').strip()
            if text:
                print(f"{prefix} {text}", flush=True)
        except Exception:
            pass

def run_full_stack():
    print("\n" + "="*60)
    print("  AI ASSESSMENT SYSTEM - STARTUP")
    print("="*60)

    # ── Step 1: Kill everything on target ports ──────────────────
    print("\n[CLEANUP] Clearing old processes on ports 5000, 8000, 5173...")
    subprocess.run("taskkill /F /IM node.exe /T",  shell=True, stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
    subprocess.run("taskkill /F /IM uvicorn.exe /T", shell=True, stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
    for port in PORTS_TO_CLEAR:
        free_port(port)
    print("[CLEANUP] Done. Waiting 2s for ports to release...")
    time.sleep(2)

    # ── Step 2: Build environment ─────────────────────────────────
    env = os.environ.copy()
    python_path = [
        BASE_DIR,
        os.path.join(BASE_DIR, "System_Integration"),
        os.path.join(BASE_DIR, "System_Integration", "System_Integration"),
        os.path.join(BASE_DIR, "Database-Integration-For-AI-Interview-System-main (2)", "Database-Integration-For-AI-Interview-System-main"),
        os.path.join(BASE_DIR, "intern1", "intern", "gpt-llm-module"),
        os.path.join(BASE_DIR, "TTS"),
    ]
    env["PYTHONPATH"] = os.pathsep.join(python_path)
    env["JWT_SECRET"] = "ai_interview_super_secret_jwt_key_2024"
    env["USE_MOCK_MODE"] = "false"
    env["TF_ENABLE_ONEDNN_OPTS"] = "0"  # Suppress TensorFlow noise

    processes = []
    names = ["API", "AUTH", "UI"]

    # ── Step 3: Start AI Backend (Port 8000) ──────────────────────
    print("\n[*] Starting AI Backend (Port 8000)...")
    fastapi_args = [
        sys.executable, "-m", "uvicorn",
        "orchestrator:app",
        "--host", "0.0.0.0",
        "--port", "8000",
        "--log-level", "warning"
    ]
    p_api = subprocess.Popen(
        fastapi_args,
        cwd=BACKEND_DIR,
        env=env,
        shell=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT
    )
    threading.Thread(target=log_watcher, args=(p_api, "[API]"), daemon=True).start()
    processes.append(p_api)
    time.sleep(1)  # Give API a 1s head start

    # ── Step 4: Start Auth Server (Port 5000) ────────────────────
    print("[*] Starting Auth Server (Port 5000)...")
    p_auth = subprocess.Popen(
        "node index.js",
        cwd=AUTH_SERVER_DIR,
        shell=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT
    )
    threading.Thread(target=log_watcher, args=(p_auth, "[AUTH]"), daemon=True).start()
    processes.append(p_auth)
    time.sleep(1)

    # ── Step 5: Start Frontend (Port 5173) ───────────────────────
    print("[*] Starting Frontend UI (Port 5173)...")
    p_vite = subprocess.Popen(
        "npm run dev -- --clearScreen false",
        cwd=FRONTEND_DIR,
        shell=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT
    )
    threading.Thread(target=log_watcher, args=(p_vite, "[UI]"), daemon=True).start()
    processes.append(p_vite)

    # ── Startup Summary ───────────────────────────────────────────
    print("\n" + "="*60)
    print("  ALL SERVICES STARTED")
    print("="*60)
    print("  Frontend (UI):   http://localhost:5173")
    print("  AI Backend:      http://localhost:8000")
    print("  Auth Server:     http://localhost:5000")
    print("="*60)
    print("  Press Ctrl+C to stop all services\n")

    # ── Health Monitor ────────────────────────────────────────────
    try:
        dead = set()
        while True:
            time.sleep(3)
            for i, p in enumerate(processes):
                if i in dead:
                    continue
                if p.poll() is not None:
                    print(f"\n[!] {names[i]} service stopped (exit code: {p.returncode}).")
                    dead.add(i)
            if len(dead) == len(processes):
                print("[!] All services stopped. Exiting.")
                break
    except KeyboardInterrupt:
        print("\n[SHUTDOWN] Stopping all services...")
        for p in processes:
            try:
                subprocess.run(f"taskkill /F /PID {p.pid} /T", shell=True,
                               stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
            except Exception:
                pass
        print("[SHUTDOWN] Done. Goodbye!")

if __name__ == "__main__":
    run_full_stack()
