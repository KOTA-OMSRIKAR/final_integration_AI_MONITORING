import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import { ChevronRight, SkipForward, Send, ShieldCheck, CheckCircle2, Mic, MicOff, RefreshCcw } from 'lucide-react';
import SubmissionModal from './SubmissionModal';

const QuestionPage = () => {
    const { domain } = useParams();
    const navigate = useNavigate();
    const { 
        sessionId,
        user, 
        currentQuestion, 
        currentQuestionIndex, 
        fetchQuestion, 
        submitAnswer, 
        endSession, 
        isLoading, 
        error,
        isCompleted 
    } = useOutletContext();
    
    const [answer, setAnswer] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const [sttSocket, setSttSocket] = useState<WebSocket | null>(null);

    const totalQuestions = 10; 

    useEffect(() => {
        if (!sessionId) return;
        const socket = new WebSocket(`ws://${window.location.hostname}:8000/ws/stt/${sessionId}`);
        setSttSocket(socket);
        return () => socket.close();
    }, [sessionId]);

    const startListening = () => {
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert('Speech Recognition is not supported in this browser. Please use Chrome.');
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.lang = 'en-US';
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);
        recognition.onerror = (event: any) => console.error('Speech error:', event.error);

        recognition.onresult = (event: any) => {
            let finalTranscript = '';
            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript;
                }
            }

            if (finalTranscript) {
                setAnswer(prev => prev + ' ' + finalTranscript);
                if (sttSocket && sttSocket.readyState === WebSocket.OPEN) {
                    sttSocket.send(JSON.stringify({
                        text: finalTranscript,
                        question_index: currentQuestionIndex
                    }));
                }
            }
        };

        recognition.start();
        (window as any)._recognition = recognition;
    };

    const stopListening = () => {
        if ((window as any)._recognition) {
            (window as any)._recognition.stop();
        }
        setIsListening(false);
    };

    const handleNext = async () => {
        stopListening();
        if (answer.trim()) {
            try {
                const response = await submitAnswer(answer);
                setAnswer('');
                if (response?.status === 'completed' || response?.status === 'terminated') {
                    setIsModalOpen(true);
                }
            } catch (err) {
                 console.error('[QuestionPage] Failed to submit answer:', err);
            }
        } else {
             alert('Please say a response before proceeding.');
        }
    };

    const handleSkip = async () => {
         try {
             await submitAnswer("[Candidate skipped question]");
             setAnswer('');
             if (currentQuestionIndex === totalQuestions) {
                  setIsModalOpen(true);
             }
         } catch (err) {
              console.error(err);
         }
    };

    const handleFinish = () => {
        endSession();
        navigate('/');
    };

    const questionText = currentQuestion?.text || 'Loading next question allocation...';

    if (isCompleted) {
         return (
             <div className="flex-1 flex flex-col items-center justify-center p-6 text-center animate-fade-in relative z-10 w-full h-full">
                  <div className="w-20 h-20 rounded-full bg-green-500/10 flex items-center justify-center mb-6">
                       <CheckCircle2 className="w-10 h-10 text-green-500" />
                  </div>
                  <h1 className="text-3xl font-bold text-[var(--text-primary)] mb-4">Assessment Completed ✅</h1>
                  <p className="text-sm text-[var(--text-secondary)] mb-12 opacity-70">Thank you for submitting your responses. Your session has finished.</p>
                  <button onClick={handleFinish} className="px-10 py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-2xl transition-all shadow-2xl active:scale-95">
                       Submit & Exit
                  </button>
             </div>
         )
    }

    if (isLoading && !currentQuestion) {
         return (
             <div className="flex-1 flex flex-col items-center justify-center w-full h-full">
                  <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
                  <p className="mt-4 text-sm text-[var(--text-secondary)] font-medium">Fetching assessment data...</p>
             </div>
         )
    }

    if (error) {
         return (
             <div className="flex-1 flex flex-col items-center justify-center p-6 text-center w-full h-full">
                  <p className="text-red-500 text-sm mb-6 bg-red-500/10 px-4 py-2 rounded-xl border border-red-500/20">Error: {error}</p>
                  <button onClick={() => fetchQuestion()} className="px-8 py-3 bg-indigo-600 rounded-xl text-white font-bold hover:bg-indigo-500 transition-all">Retry Fetch</button>
             </div>
         )
    }

    return (
        <div className="h-full w-full flex flex-col p-2 md:p-4">
             <SubmissionModal isOpen={isModalOpen} onConfirm={handleFinish} />

            <div className="flex-1 flex flex-col w-full h-full">
                {/* Header Indicator */}
                <div className="mb-10 flex items-center justify-between">
                    <div className="flex items-baseline gap-2">
                        <span className="text-5xl font-bold text-[var(--text-primary)] tracking-tighter">{currentQuestionIndex}</span>
                        <span className="text-[var(--text-secondary)] text-xl font-medium opacity-30">/ {totalQuestions}</span>
                    </div>
                </div>

                {/* Question Area */}
                <div className="flex-1 flex flex-col justify-between">
                    <div className="space-y-6">
                        <div className="flex items-center gap-3">
                            <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-[0.3em]">Active Question</span>
                            <div className="h-px flex-1 bg-white/5" />
                        </div>
                        <h2 className="text-3xl md:text-4xl font-bold text-[var(--text-primary)] leading-tight tracking-tight">
                            {questionText}
                        </h2>
                    </div>

                    {/* Transcript Area — MAXIMIZED SPACE */}
                    <div className="my-10 relative flex-1 min-h-[120px] flex flex-col">
                        <div className="mb-3 flex items-center justify-between px-2">
                            <span className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-[0.2em] flex items-center gap-2">
                                <Mic size={12} className={isListening ? 'text-red-500' : ''} />
                                {isListening ? 'Voice Capture Active' : 'Transcript Container'}
                            </span>
                            {isListening && (
                                <div className="flex gap-0.5 items-center">
                                    {[1, 2, 3].map(i => <div key={i} className="w-1 h-3 bg-red-500 rounded-full animate-pulse" />)}
                                </div>
                            )}
                        </div>
                        
                        <textarea
                            value={answer}
                            readOnly
                            placeholder="Your voice response will appear here..."
                            className="w-full flex-1 bg-white/[0.03] text-[var(--text-primary)] border border-white/10 rounded-[2.5rem] py-8 px-10 text-lg font-medium placeholder:text-white/20 outline-none focus:border-indigo-500/30 transition-all resize-none leading-relaxed cursor-default shadow-[inset_0_0_50px_rgba(0,0,0,0.2)]"
                        />

                        {/* Integrated Voice Controller */}
                        <div className="absolute bottom-8 right-8 flex items-center gap-3">
                            {answer && (
                                <button
                                    onClick={() => setAnswer('')}
                                    title="Reset Answer"
                                    className="p-5 rounded-2xl bg-white/5 border border-white/10 text-[var(--text-secondary)] hover:text-red-400 hover:bg-red-400/5 transition-all shadow-xl backdrop-blur-md group"
                                >
                                    <RefreshCcw size={20} className="group-active:rotate-180 transition-transform duration-500" />
                                </button>
                            )}
                            <button
                                onClick={isListening ? stopListening : startListening}
                                className={`flex items-center gap-4 px-10 py-5 rounded-[2rem] font-bold text-xs uppercase tracking-[0.2em] transition-all duration-500 shadow-2xl ${
                                    isListening 
                                    ? 'bg-red-500 text-white hover:bg-red-600 scale-105' 
                                    : 'bg-indigo-600 text-white hover:bg-indigo-500 hover:shadow-indigo-600/40 active:scale-95'
                                }`}
                            >
                                {isListening ? (
                                    <><MicOff size={20} /> Stop</>
                                ) : (
                                    <><Mic size={20} /> Speak</>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Footer Controls */}
                    <div className="pt-8 border-t border-white/5 flex items-center justify-between">
                        <button
                            onClick={handleSkip}
                            disabled={isListening}
                            className="px-8 py-4 rounded-xl text-[var(--text-secondary)] hover:text-white disabled:opacity-20 transition-all text-xs font-bold uppercase tracking-widest flex items-center gap-3 group"
                        >
                            <SkipForward size={18} className="opacity-30 group-hover:opacity-100 transition-all" />
                            Skip Phase
                        </button>

                        <button
                            onClick={handleNext}
                            className="px-12 py-5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition-all duration-300 text-xs uppercase tracking-widest flex items-center gap-4 shadow-2xl shadow-indigo-600/30 active:scale-95 group"
                        >
                            {currentQuestionIndex === totalQuestions ? 'Finalize Session' : 'Next Question'}
                            {currentQuestionIndex === totalQuestions ? <Send size={20} /> : <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default QuestionPage;
