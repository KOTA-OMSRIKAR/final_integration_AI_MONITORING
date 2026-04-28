import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Home, ArrowRight, Trophy, ShieldCheck } from 'lucide-react';

const AssessmentSuccess = () => {
    const navigate = useNavigate();

    // Clear any remaining assessment metadata from localStorage on arrival
    useEffect(() => {
        localStorage.removeItem('assessment_session_id');
        // We keep user data so they don't have to log in again immediately if they want to see dashboard,
        // but session must be cleared.
    }, []);

    return (
        <div className="min-h-screen w-full bg-[var(--bg-primary)] flex flex-col items-center justify-center p-6 relative overflow-hidden">
            {/* Ambient Background */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-500/10 blur-[120px] rounded-full animate-pulse" />
                <div className="absolute bottom-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-500/10 blur-[120px] rounded-full" />
            </div>

            <div className="w-full max-w-2xl text-center relative z-10">
                {/* Modern Success Icon */}
                <div className="mb-10 relative">
                    <div className="w-24 h-24 bg-green-500/10 rounded-[2.5rem] flex items-center justify-center mx-auto border border-green-500/20 shadow-[0_0_50px_rgba(34,197,94,0.2)] animate-in zoom-in duration-700">
                        <CheckCircle2 size={48} className="text-green-500" strokeWidth={1.5} />
                    </div>
                </div>

                <div className="animate-in fade-in slide-in-from-bottom-6 duration-700 delay-200">
                    <h1 className="text-4xl md:text-5xl font-bold text-[var(--text-primary)] mb-6 tracking-tight">
                        Assessment Submitted!
                    </h1>
                    <p className="text-[var(--text-secondary)] text-lg mb-12 max-w-lg mx-auto leading-relaxed">
                        Your session has been successfully recorded and transmitted for AI evaluation. 
                        Your results will be processed shortly.
                    </p>

                    {/* Stats Summary Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-12">
                        <div className="p-6 rounded-3xl bg-white/5 border border-white/10 flex items-center gap-4 text-left">
                            <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                                <Trophy size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest">Integrity Status</p>
                                <p className="text-sm font-semibold text-white">Verified Secure</p>
                            </div>
                        </div>
                        <div className="p-6 rounded-3xl bg-white/5 border border-white/10 flex items-center gap-4 text-left">
                            <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center text-green-500">
                                <ShieldCheck size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-green-500 uppercase tracking-widest">Session Logic</p>
                                <p className="text-sm font-semibold text-white">All Steps Completed</p>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col items-center justify-center gap-4">
                        <button
                            onClick={() => {
                                localStorage.removeItem('user_data');
                                localStorage.removeItem('has_seen_instructions');
                                window.location.href = '/';
                            }}
                            className="w-full sm:w-auto px-12 py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-2xl transition-all shadow-2xl flex items-center justify-center gap-3 active:scale-95 group"
                        >
                            Return to Login
                            <Home size={18} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Footer Reference */}
            <div className="absolute bottom-10 left-0 right-0 text-center opacity-30">
                <p className="text-[10px] font-bold uppercase tracking-[0.4em] text-[var(--text-secondary)]">
                    Secure AI Assessment Framework v2.0
                </p>
            </div>
        </div>
    );
};

export default AssessmentSuccess;
