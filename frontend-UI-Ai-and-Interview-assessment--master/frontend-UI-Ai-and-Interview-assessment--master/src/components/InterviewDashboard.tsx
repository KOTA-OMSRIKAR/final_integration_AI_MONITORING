import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Outlet, useLocation, useParams } from 'react-router-dom';
import { Camera, CameraOff, Mic, MicOff, PhoneOff, User, AlertCircle, Monitor, MonitorOff, LogOut, ShieldCheck } from 'lucide-react';
import { useSession } from '../hooks/useSession';
import { useLoading } from '../context/LoadingContext';
import AssessmentSuccess from '../assessment/AssessmentSuccess';

/**
 * Premium Interview Dashboard - Google Meet Style
 */
interface DashboardProps {
    onEnd: () => void;
}

export default function InterviewDashboard({ onEnd }: DashboardProps) {
    const location = useLocation();
    const { domain } = useParams();
    const session = useSession("test-user"); // Using hardcoded user for now as per system design
    const [phase, setPhase] = useState<'loading' | 'live' | 'error'>('loading'); 
    const [isCameraOn, setIsCameraOn] = useState(true);
    const [isMicOn, setIsMicOn] = useState(true);
    const [isScreenSharing, setIsScreenSharing] = useState(false);
    const [isSecured, setIsSecured] = useState(false); 
    const [violations, setViolations] = useState(0);
    const [showWarning, setShowWarning] = useState(false);
    const [warningMsg, setWarningMsg] = useState('');
    const [infoMsg, setInfoMsg] = useState('');
    const [errorHeader, setErrorHeader] = useState('');
    const [errorMessage, setErrorMessage] = useState('');
    const [liveTranscript, setLiveTranscript] = useState('');   // live Whisper transcript
    const [isEnding, setIsEnding] = useState(false);             // Is user confirming exit?
    const [isNoPerson, setIsNoPerson] = useState(false);
    const [isMultiPerson, setIsMultiPerson] = useState(false);
    const [isPhoneDetected, setIsPhoneDetected] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);

    // Persistent Refs
    const streamRef = useRef<MediaStream | null>(null);
    const screenStreamRef = useRef<MediaStream | null>(null);
    const isScreenSharingRef = useRef(false);
    const isRequestingScreenRef = useRef(false);
    const hasRequestedRef = useRef(false);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [sessionId, setSessionId] = useState<number | null>(null);
    const wsRef = useRef<WebSocket | null>(null);
    const sttWsRef = useRef<WebSocket | null>(null);         // Whisper STT socket
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const lastAlertTimeRef = useRef<number>(0);
    const serverViolationsRef = useRef<number>(0);

    /**
     * Media Management - Singleton Pattern
     */
    const stopTracks = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(track => track.stop());
            screenStreamRef.current = null;
        }
    }, []);

    const toggleCamera = useCallback(() => {
        if (streamRef.current) {
            const videoTrack = streamRef.current.getVideoTracks()[0];
            if (videoTrack) {
                videoTrack.enabled = !videoTrack.enabled;
                setIsCameraOn(videoTrack.enabled);
            }
        }
    }, []);

    const toggleMic = useCallback(() => {
        if (streamRef.current) {
            const audioTrack = streamRef.current.getAudioTracks()[0];
            if (audioTrack) {
                audioTrack.enabled = !audioTrack.enabled;
                setIsMicOn(audioTrack.enabled);
            }
        }
    }, []);

    const handleEndInterview = useCallback(() => {
        setIsEnding(true);
    }, []);

    const confirmEndInterview = useCallback(async (status: string = "COMPLETED") => {
        if (sessionId) {
            try {
                await fetch(`http://localhost:8000/session/${sessionId}/end?status=${status}`, { method: 'POST' });
            } catch (err) {
                console.error("Failed to sync session end:", err);
            }
        }
        stopTracks();
        onEnd();
    }, [sessionId, stopTracks, onEnd]);

    const handleForcedTermination = useCallback(() => {
        confirmEndInterview("TERMINATED_BY_SYSTEM");
    }, [confirmEndInterview]);

    const cancelEndInterview = useCallback(() => {
        setIsEnding(false);
    }, []);

    const startInterview = useCallback(async () => {
        if (hasRequestedRef.current) return;
        hasRequestedRef.current = true;
        setErrorMessage('');

        try {
            console.log("[Camera] Requesting getUserMedia...");
            const mediaStream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
                audio: true,
            });

            streamRef.current = mediaStream;
            console.log("[Camera] Stream acquired:", mediaStream.getTracks().map(t => t.kind + ':' + t.label));

            // Attach stream directly — videoRef may or may not be mounted yet
            if (videoRef.current) {
                videoRef.current.srcObject = mediaStream;
                videoRef.current.play().catch(e => console.warn("[Camera] autoplay:", e));
                console.log("[Camera] Stream attached directly to videoRef.");
            }

            setIsCameraOn(true);
            setPhase('live'); // triggers re-render that mounts video & runs useEffect
        } catch (err: any) {
            hasRequestedRef.current = false;
            setPhase('error');
            setErrorHeader('Camera Access Error');
            if (err.name === 'NotAllowedError') {
                setErrorMessage('Camera access denied. Click the camera icon in the address bar, allow access, then click Retry.');
            } else if (err.name === 'NotFoundError') {
                setErrorMessage('No camera found. Connect a webcam and retry.');
            } else {
                setErrorMessage(`Camera error (${err.name}): Close other apps using the camera and retry.`);
            }
            console.error("[Camera] getUserMedia failed:", err.name, err.message);
        }
    }, []);

    /**
     * Security: Fullscreen Enforcement & Backend Session Sync
     */
    const enterFullscreen = useCallback(async () => {
        // Step 1: Get camera/mic access FIRST (critical path)
        await startInterview();

        // Step 2: Try fullscreen as best effort — don't crash if it fails
        try {
            if (!document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
            }
        } catch (err) {
            console.warn("[Security] Fullscreen not available in this context. Continuing without it.");
        }

        setIsSecured(true);
        setShowWarning(false);

        // Step 3: Start AI monitoring session
        if (!sessionId) {
            try {
                const res = await fetch('http://localhost:8000/session/start?user_id=1', { method: 'POST' });
                const data = await res.json();
                setSessionId(data.session_id);
                console.log("[AI] Monitoring Session Active:", data.session_id);
            } catch (err) {
                console.error("[AI] Failed to sync session with backend:", err);
            }
        }
    }, [sessionId, startInterview]);

    const handleScreenShareEnd = useCallback(() => {
        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(track => track.stop());
            screenStreamRef.current = null;
        }
        isScreenSharingRef.current = false;
        setIsScreenSharing(false);

        // Notify and Force Fullscreen
        setInfoMsg("Screen sharing has ended. You have entered Fullscreen Mode. Please continue your interview.");
        enterFullscreen();
    }, [enterFullscreen]);

    const toggleScreenShare = useCallback(async () => {
        if (isScreenSharing) {
            handleScreenShareEnd();
        } else {
            // Start screen sharing
            isRequestingScreenRef.current = true;
            try {
                const screenStream = await navigator.mediaDevices.getDisplayMedia({
                    video: true,
                    audio: false // We keep the mic from the user audio stream
                });

                screenStreamRef.current = screenStream;

                // SECURITY: Enforce "Entire Screen" sharing (not tab/window)
                const settings = screenStream.getVideoTracks()[0].getSettings();
                if (settings && settings.displaySurface && settings.displaySurface !== 'monitor') {
                    screenStream.getTracks().forEach(track => track.stop());
                    alert("SECURITY REQUIREMENT: You MUST share your ENTIRE SCREEN (desktop), not just a tab or window, to maintain assessment integrity.");
                    return;
                }

                // Handle when user clicks "Stop sharing" in browser UI
                screenStream.getVideoTracks()[0].onended = () => {
                    handleScreenShareEnd();
                };

                isScreenSharingRef.current = true;
                setIsScreenSharing(true);
                setInfoMsg(''); // Clear any previous info message

                // Re-enforce Fullscreen after sharing starts
                setTimeout(() => {
                    enterFullscreen();
                }, 500);
            } catch (err) {
                console.error("Screen sharing failed:", err);
            } finally {
                isRequestingScreenRef.current = false;
            }
        }
    }, [isScreenSharing, handleScreenShareEnd, enterFullscreen]);

    /**
     * Security: Keyboard & UI Restrictions
     */
    const handleViolation = useCallback(async (msg: string) => {
        if (!isSecured || isEnding) return;

        setViolations(v => {
            const next = v + 1;
            if (next >= 3) {
                handleForcedTermination();
            }
            return next;
        });

        // Backend Sync
        if (sessionId) {
            try {
                const eventType = msg.includes("Tab switch") ? "TAB_SWITCH" : "WINDOW_BLUR";
                await fetch(`http://localhost:8000/session/${sessionId}/proctor/event?event_type=${eventType}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ risk_increment: 0.1, severity: 2 })
                });
            } catch (err) {
                console.error("Failed to sync manual violation:", err);
            }
        }

        setWarningMsg(msg);
        setShowWarning(true);
    }, [isSecured, stopTracks, sessionId]);

    useEffect(() => {
        return () => stopTracks();
    }, [stopTracks]);

    /**
     * Security: Multi-Tab Prevention (disabled - causes false triggers from previous sessions)
     */
    // Note: BroadcastChannel check disabled as it causes camera init failures
    // when stale tabs from previous sessions are still open.
    useEffect(() => {
        // Multi-tab prevention placeholder
        return () => {};
    }, []);



    useEffect(() => {
        if (!isSecured) return;

        const isExempt = () => isScreenSharingRef.current || isRequestingScreenRef.current;

        const handleBlur = () => {
            if (!isExempt() && !isEnding) handleViolation("Window focus lost! Please stay on the assessment page.");
        };
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden' && !isExempt()) {
                handleViolation("Tab switch detected! This activity is logged.");
            }
        };
        const handleContextMenu = (e: MouseEvent) => {
            e.preventDefault();
            return false;
        };
        const handleFullscreenChange = () => {
            if (!document.fullscreenElement && !isExempt() && !isEnding) {
                handleViolation("Fullscreen exited! Assessment must be taken in fullscreen mode.");
            } else if (!document.fullscreenElement && (isExempt() || isEnding)) {
                setTimeout(() => {
                    if (!document.fullscreenElement && (isExempt() || isEnding)) {
                        enterFullscreen().catch(() => { });
                    }
                }, 1000);
            }
        };

        window.addEventListener('blur', handleBlur);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('fullscreenchange', handleFullscreenChange);

        return () => {
            window.removeEventListener('blur', handleBlur);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
        };
    }, [isSecured, handleViolation, enterFullscreen]);

    /**
     * Keyboard Shortcuts Handler
     */
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (phase !== 'live') return;

            switch (e.key.toLowerCase()) {
                case 'm':
                    if (isSecured) toggleMic();
                    break;
                case 'c':
                    if (isSecured) toggleCamera();
                    break;
                case 's':
                    if (isSecured) toggleScreenShare();
                    break;
                case 'escape':
                    if (isSecured) handleEndInterview();
                    break;
            }

            // Security: Block sensitive hotkeys
            const isCtrl = e.ctrlKey || e.metaKey;
            const key = e.key.toLowerCase();

            if (
                (isCtrl && (key === 'u' || key === 's' || key === 'i' || key === 'j')) ||
                (isCtrl && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
                key === 'f12'
            ) {
                e.preventDefault();
                handleViolation("Developer tools and source viewing are disabled.");
                return false;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [phase, toggleMic, toggleCamera, toggleScreenShare, handleEndInterview, handleViolation, isSecured]);

    /**
     * Auto-start Assessment Session if on question page
     */
    useEffect(() => {
        const isQuestionPage = location.pathname.includes('/assessment/question');
        if (isQuestionPage && !session.sessionId && !session.isLoading && !session.error && !session.isCompleted) {
            console.log("[Dashboard] Auto-starting assessment session for domain:", domain);
            // Wrap in try/catch — startSession re-throws on failure which crashes the component
            session.startSession("test-user", domain || "web-dev").catch((err: any) => {
                console.warn("[Dashboard] Session start failed (non-fatal):", err?.message || err);
            });
        }
    }, [location.pathname, session.sessionId, session.isLoading, session.error, session.isCompleted, domain]);

    /**
     * Video Attachment Effect — fires whenever stream or camera state changes
     * Acts as a safety net in case direct assignment in startInterview missed the videoRef
     */
    useEffect(() => {
        const videoElement = videoRef.current;
        const currentStream = isScreenSharing ? screenStreamRef.current : streamRef.current;

        if (!videoElement || !currentStream) return;

        if (videoElement.srcObject !== currentStream) {
            videoElement.srcObject = currentStream;
            console.log("[Camera] srcObject attached via safety-net effect.");
        }
        if (isCameraOn) {
            videoElement.play().catch(err => {
                if (err.name !== 'AbortError') {
                    console.error("[Camera] Video play() failed:", err.name);
                }
            });
        }
    }, [phase, isScreenSharing, isCameraOn]);

    /**
     * Tablet Safety: Restrict Touch Gestures
     */
    useEffect(() => {
        if (!isSecured) return;

        const preventGestures = (e: TouchEvent) => {
            if (e.touches.length > 1) {
                e.preventDefault();
                handleViolation("Multi-touch gestures are restricted during the assessment.");
            }
        };

        window.addEventListener('touchstart', preventGestures, { passive: false });
        return () => window.removeEventListener('touchstart', preventGestures);
    }, [isSecured, handleViolation]);

    // --- COMPONENTS ---

    /**
     * AI Processing Bridge (WebSockets)
     */
    useEffect(() => {
        if (!sessionId || !isSecured) return;

        console.log("[AI] Connecting to proctoring engine...");
        const wsHost = window.location.hostname || 'localhost';
        const socket = new WebSocket(`ws://${wsHost}:8000/ws/proctor/${sessionId}`);
        wsRef.current = socket;

        socket.onopen = () => setIsAnalyzing(true);
        socket.onclose = () => setIsAnalyzing(false);

        socket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                console.log("[DEBUG PROC] Incoming Data:", data);
                const now = Date.now();
                const canAlert = (now - lastAlertTimeRef.current) > 3000;

                // 1. Handle Critical Visual Violations
                if (typeof data.no_person !== 'undefined') setIsNoPerson(data.no_person);
                if (typeof data.multiple_persons !== 'undefined') setIsMultiPerson(data.multiple_persons);
                if (typeof data.phone_detected !== 'undefined') setIsPhoneDetected(data.phone_detected);

                if (data.multiple_persons) {
                    if (canAlert) {
                        const msg = "AI CRITICAL ALERT: Multiple persons detected in frame!";
                        setViolations(v => {
                            const next = v + 1;
                            if (next >= 3) handleForcedTermination();
                            return next;
                        });
                        setWarningMsg(msg);
                        setShowWarning(true);
                        lastAlertTimeRef.current = now;
                    }
                }

                // 2. Sync regular violations (Face/Eye)
                if (data.violations) {
                    const totalServer = data.violations.face + data.violations.eye;
                    if (totalServer > serverViolationsRef.current) {
                        const diff = totalServer - serverViolationsRef.current;
                        serverViolationsRef.current = totalServer;

                        setViolations(v => {
                            const next = v + diff;
                            if (next >= 3) handleForcedTermination();
                            return next;
                        });

                        if (canAlert) {
                            setWarningMsg("AI Alert: Face or Gaze violation detected.");
                            setShowWarning(true);
                            lastAlertTimeRef.current = now;
                        }
                    }
                }
            } catch (err) {
                console.error("[AI] Message decode error:", err);
            }
        };

        // Capture Loop: Send frame to AI backend every 800ms
        const captureInterval = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN && videoRef.current && isCameraOn) {
                const video = videoRef.current;

                // Use a hidden canvas to grab the frame
                if (!canvasRef.current) canvasRef.current = document.createElement('canvas');
                const canvas = canvasRef.current;
                canvas.width = 1280; // Match 720p high-precision YOLO
                canvas.height = 720;
                const ctx = canvas.getContext('2d');

                if (ctx) {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    const base64Frame = canvas.toDataURL('image/jpeg', 0.8); // Slightly higher quality
                    socket.send(base64Frame);
                }
            }
        }, 800);

        return () => {
            clearInterval(captureInterval);
            socket.close();
            console.log("[AI] Disconnected from server.");
        };
    }, [sessionId, isSecured, isCameraOn]); // Removed violations to prevent constant reconnects

    /**
     * Whisper STT — connects to /ws/stt and records audio in 5-second chunks
     */
    const [isListeningPaused, setIsListeningPaused] = useState(false);

    /**
     * Whisper STT — Silence Detection Logic
     * Speaks -> Wait 3s Silence -> Send Blob -> Cool Down 10s -> Restart
     */
    /**
     * Whisper STT — Dual Mode: Live Captions + Silence-based Sentence Blocking
     */
    /**
     * Whisper STT — "Snapshot" Mode
     * Captures valid 3s chunks while speaking (for live captions)
     * Stops after 3s of silence and waits 10s before resuming (user requirement)
     */
    /**
     * Chrome Native STT — Web Speech API
     * Extremely fast, accurate, and avoids audio chunking issues.
     * Rule: Wait for 3s silence -> Stop & Save -> Wait 10s Cool Down -> Restart
     */
    useEffect(() => {
        if (!sessionId || !isSecured || isListeningPaused) return;

        // Check for Web Speech API Support
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            console.warn("Speech Recognition not supported in this browser.");
            return;
        }

        console.log("[STT] Starting Native Chrome Recognition...");
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        const sttSocket = new WebSocket(`ws://localhost:8000/ws/stt/${sessionId}`);
        sttWsRef.current = sttSocket;

        let silenceTimer: any = null;

        recognition.onresult = (event: any) => {
            let finalTranscript = '';
            let interimTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript;
                } else {
                    interimTranscript += event.results[i][0].transcript;
                }
            }

            // Update Live UI
            if (interimTranscript || finalTranscript) {
                setLiveTranscript(interimTranscript || finalTranscript);

                // --- RULE: 3s SILENCE DETECTION ---
                if (silenceTimer) clearTimeout(silenceTimer);
                silenceTimer = setTimeout(() => {
                    if (sttSocket.readyState === WebSocket.OPEN) {
                        const fullText = finalTranscript || interimTranscript;
                        sttSocket.send(JSON.stringify({ text: fullText, is_final: true, language: "en" }));
                        console.log("[STT] 3s Silence. Stopping for cooldown...");
                        recognition.stop();
                    }
                }, 3000);
            }
        };

        recognition.onend = () => {
            console.log("[STT] Recognition Session Ended. Starting 10s Cool Down...");
            setIsListeningPaused(true);
            setTimeout(() => {
                setIsListeningPaused(false);
                console.log("[STT] 10s Cool Down Finished. Re-starting...");
            }, 10000);
        };

        recognition.onerror = (event: any) => {
            console.error("[STT] Recognition Error:", event.error);
        };

        recognition.start();

        return () => {
            recognition.stop();
            if (silenceTimer) clearTimeout(silenceTimer);
            sttSocket.close();
        };
    }, [sessionId, isSecured, isListeningPaused]);

    // --- SECURITY OVERLAY ---
    const SecurityOverlay = () => {
        if (!isSecured) {
            return (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/90 backdrop-blur-xl animate-fade-in p-6">
                    <div className="glass-card max-w-lg p-10 text-center border-indigo-500/20">
                        <div className="w-20 h-20 bg-indigo-500/10 rounded-full flex items-center justify-center mx-auto mb-8 animate-pulse">
                            <AlertCircle className="w-10 h-10 text-indigo-400" />
                        </div>
                        <h2 className="text-2xl font-bold mb-4 text-[var(--text-primary)]">Start Secure Assessment</h2>
                        <ul className="text-white text-sm text-left mb-10 space-y-4 px-4 bg-slate-900 shadow-inner p-6 rounded-2xl border border-white/5">
                            <li className="flex items-start gap-3">
                                <span className="w-5 h-5 bg-indigo-500/20 rounded-full flex items-center justify-center text-[10px] text-indigo-400 font-bold shrink-0 mt-0.5">1</span>
                                Fullscreen mode is required to maintain integrity.
                            </li>
                            <li className="flex items-start gap-3">
                                <span className="w-5 h-5 bg-indigo-500/20 rounded-full flex items-center justify-center text-[10px] text-indigo-400 font-bold shrink-0 mt-0.5">2</span>
                                AI proctoring will monitor your presence and gaze.
                            </li>
                            <li className="flex items-start gap-3">
                                <span className="w-5 h-5 bg-indigo-500/30 rounded-full flex items-center justify-center text-[10px] text-indigo-300 font-bold shrink-0 mt-0.5">3</span>
                                Tab switching is strictly prohibited and logged.
                            </li>
                        </ul>
                        <button
                            onClick={() => enterFullscreen()}
                            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-4 rounded-xl shadow-[0_10px_30px_rgba(79,70,229,0.3)] transition-all active:scale-[0.98] text-sm"
                        >
                            Agree & Enter Fullscreen
                        </button>
                    </div>
                </div>
            );
        }

        if (showWarning && isSecured) {
            return (
                <div className="fixed inset-0 z-[300] flex items-center justify-center bg-red-950/80 backdrop-blur-md animate-fade-in p-6">
                    <div className="glass-card max-w-sm p-8 text-center border-red-500/30">
                        <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                            <AlertCircle className="w-8 h-8 text-red-500" />
                        </div>
                        <h3 className="text-xl font-bold text-[var(--accent-red)] mb-2">Warning: {violations}/3</h3>
                        <p className="text-[var(--text-primary)] font-bold text-sm mb-8 leading-relaxed">{warningMsg}</p>
                        <button
                            onClick={enterFullscreen}
                            className="w-full bg-[var(--accent-red)] text-white font-bold py-3.5 rounded-xl shadow-lg hover:shadow-red-500/20 transition-all text-xs"
                        >
                            Refocus & Re-enter Fullscreen
                        </button>
                    </div>
                </div>
            );
        }

        if (infoMsg && isSecured) {
            return (
                <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-950/80 backdrop-blur-md animate-fade-in p-6">
                    <div className="glass-card max-w-md p-8 text-center border-indigo-500/20">
                        <div className="w-16 h-16 bg-indigo-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                            <Monitor className="w-8 h-8 text-indigo-400" />
                        </div>
                        <h3 className="text-xl font-bold text-[var(--text-primary)] mb-2">Assessment Secured</h3>
                        <p className="text-[var(--text-secondary)] text-sm mb-8 leading-relaxed font-bold">{infoMsg}</p>
                        <button
                            onClick={() => {
                                setInfoMsg('');
                                enterFullscreen();
                            }}
                            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3.5 rounded-xl shadow-lg transition-all text-xs"
                        >
                            Continue Interview
                        </button>
                    </div>
                </div>
            );
        }

        if (isEnding && isSecured) {
            return (
                <div className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-950/90 backdrop-blur-xl animate-fade-in p-6">
                    <div className="glass-card max-w-sm p-8 text-center border-indigo-500/20">
                        <div className="w-16 h-16 bg-indigo-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                            <LogOut className="w-8 h-8 text-indigo-400" />
                        </div>
                        <h3 className="text-xl font-bold text-[var(--text-primary)] mb-2">End Assessment?</h3>
                        <p className="text-[var(--text-secondary)] text-sm mb-8 leading-relaxed font-bold">Are you sure you want to submit your assessment and end the call now?</p>
                        <div className="flex gap-4">
                            <button
                                onClick={() => confirmEndInterview()}
                                className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-3.5 rounded-xl shadow-lg transition-all text-xs"
                            >
                                Yes, Submit
                            </button>
                            <button
                                onClick={cancelEndInterview}
                                className="flex-1 bg-slate-800 hover:bg-slate-700 text-white font-bold py-3.5 rounded-xl border border-white/5 transition-all text-xs"
                            >
                                Continue
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return null;
    };

    // --- RENDERING ---

    // --- FINAL RENDER ---
    return (
        <div className="min-h-screen bg-[var(--bg-primary)]">
            <SecurityOverlay />

            {phase === 'loading' && (
                <div className="relative w-full h-screen flex flex-col items-center justify-center p-4 animate-fade-in bg-[var(--bg-primary)]">
                    <div className="flex flex-col items-center gap-6">
                        <div className="w-16 h-16 rounded-full border-4 border-indigo-500/20 border-t-indigo-500 animate-spin" />
                        <div className="text-center">
                            <h2 className="text-xl font-bold mb-2">Setting Up Hardware</h2>
                            <p className="text-sm text-[var(--text-secondary)]">Please allow camera and microphone access...</p>
                        </div>
                    </div>
                </div>
            )}

            {phase === 'error' && (
                <div className="relative w-full h-screen flex items-center justify-center bg-[var(--bg-primary)] overflow-hidden">
                    <div className="w-full max-w-md mx-auto p-4 z-10 animate-fade-in">
                        <div className="glass-card p-10 text-center">
                            <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
                                <AlertCircle className="w-8 h-8 text-red-400" />
                            </div>
                            <h2 className="text-xl font-bold text-[var(--accent-red)] mb-3 leading-tight drop-shadow-sm">{errorHeader}</h2>
                            <p className="text-[var(--text-secondary)] text-xs mb-8 leading-relaxed font-bold px-4">{errorMessage}</p>
                            <button
                                onClick={() => {
                                    hasRequestedRef.current = false;
                                    startInterview();
                                }}
                                className="w-full bg-slate-800/80 hover:bg-slate-700 text-white font-bold py-3.5 rounded-xl border border-white/5 transition-all active:scale-95 text-xs"
                            >
                                Go Back & Retry
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {phase === 'live' && (
                <div className="h-screen w-full bg-[var(--bg-primary)] flex flex-col md:flex-row p-6 gap-6 relative overflow-hidden">
                    
                    {/* LEFT PANEL: Camera Feed & Question Context */}
                    <div className="flex-[0.6] flex flex-col gap-6 h-full relative">
                        {/* Status Badge */}
                        <div className="absolute top-4 right-4 z-50 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-xl border border-white/10">
                            <div className={`w-2 h-2 rounded-full ${isAnalyzing ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                            <span className="text-[10px] font-bold text-white uppercase tracking-widest leading-none">
                                AI {isAnalyzing ? 'Connected' : 'Offline'}
                            </span>
                        </div>
                        {/* Violation Alert Overlay — HIGH FIDELITY SPECIFIC ALERTS */}
                        {(violations > 0 || isPhoneDetected || isMultiPerson || isNoPerson) && (
                            <div className="absolute inset-x-6 top-10 z-[100] animate-pulse">
                                <div className="bg-red-600/90 text-white px-6 py-4 rounded-3xl shadow-[0_0_50px_rgba(220,38,38,0.5)] flex flex-col gap-1 items-center justify-center border border-red-500/50 backdrop-blur-md">
                                    <div className="flex items-center gap-3">
                                        <AlertCircle size={20} />
                                        <span className="text-sm font-bold uppercase tracking-wider">
                                            {isNoPerson ? "CRITICAL: No candidate detected" :
                                             isMultiPerson ? "CRITICAL: Multiple persons detected" :
                                             isPhoneDetected ? "CRITICAL: Electronic device detected" :
                                             `Security Alert: ${violations}/3 Violations Recorded`}
                                        </span>
                                    </div>
                                    <p className="text-[10px] opacity-80 uppercase tracking-[0.2em] font-medium">
                                        {isNoPerson ? "Please return to the camera view immediately" :
                                         isMultiPerson ? "Only one person is permitted during assessment" :
                                         isPhoneDetected ? "Use of unauthorized devices is strictly prohibited" :
                                         "Please maintain center gaze and face visibility"}
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Camera Preview - SHRUNK SIZE */}
                        <div className="relative rounded-[3rem] overflow-hidden bg-black w-[320px] aspect-video mx-auto shadow-2xl border border-white/10 group mb-4">
                            <video
                                ref={videoRef}
                                autoPlay
                                muted
                                playsInline
                                className={`w-full h-full object-cover transition-opacity duration-700 ${isCameraOn ? 'opacity-100' : 'opacity-0'}`}
                            />

                            {/* Camera OFF Layout */}
                            {!isCameraOn && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 animate-fade-in">
                                    <User className="w-16 h-16 text-slate-700 mb-4" />
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Camera Off</span>
                                </div>
                            )}

                            {/* Live Whisper Transcript Caption (Subtitles) - Relocated to Btm Center */}
                            {liveTranscript && (
                                <div className="absolute bottom-10 left-1/2 -translate-x-1/2 max-w-[80%] bg-black/60 backdrop-blur-md rounded-[1.5rem] px-8 py-4 border border-white/10 animate-fade-in z-[60] text-center shadow-2xl">
                                    <p className="text-white text-[15px] font-medium leading-relaxed italic opacity-95">"{liveTranscript}"</p>
                                </div>
                            )}
                        </div>

                        {/* Controls Bar - HIGH INTEGRITY MODE (No Mute/Camera Off) */}
                        <div className="flex items-center justify-between w-full py-5 px-10 bg-white/5 border border-white/10 rounded-3xl shadow-2xl backdrop-blur-xl">
                            
                            <div className="flex items-center gap-4">
                                <div className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/20 rounded-full animate-pulse">
                                    <div className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                                    <span className="text-[10px] font-bold text-red-500 uppercase tracking-widest">Live Security Monitoring Active</span>
                                </div>
                            </div>

                            <div className="flex items-center gap-6">
                                <div className="w-[1px] h-8 bg-white/10 mx-2" />

                                <button
                                    onClick={handleEndInterview}
                                    className="meet-btn off hover:bg-red-500 transition-colors"
                                    aria-label="End assessment"
                                >
                                    <PhoneOff size={22} strokeWidth={2.5} />
                                </button>
                            </div>
                        </div>
                    </div>
                    
                    {/* RIGHT PANEL: Question & Voice Capture (The "Speak Up" Area) */}
                    <div className="w-full md:w-[450px] lg:w-[500px] h-full flex flex-col bg-white/5 border border-white/10 rounded-[2.5rem] overflow-hidden shadow-2xl relative">
                        <div className="absolute top-6 left-1/2 -translate-x-1/2 w-12 h-1 bg-white/10 rounded-full" />
                        <div className="flex-1 overflow-y-auto custom-scrollbar mt-4">
                            <Outlet context={{
                                user: { name: 'Test User' },
                                sessionId,
                                ...session
                            }} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
