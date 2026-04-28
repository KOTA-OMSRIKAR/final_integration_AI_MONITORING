import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Brain, Code, Database, ChevronRight } from 'lucide-react';
import { useLoading } from '../context/LoadingContext';

const domains = [
    { id: 'ai-ml', name: 'AI / Machine Learning', icon: <Brain size={24} />, description: 'Neural networks, LLMs, and predictive modeling.', color: 'from-purple-500/20 to-indigo-500/20', glow: 'shadow-purple-500/20' },
    { id: 'web-dev', name: 'Web Development', icon: <Code size={24} />, description: 'Modern frameworks, APIs, and responsive design.', color: 'from-blue-500/20 to-cyan-500/20', glow: 'shadow-blue-500/20' },
    { id: 'data-science', name: 'Data Science', icon: <Database size={24} />, description: 'Data analysis, visualization, and statistics.', color: 'from-emerald-500/20 to-teal-500/20', glow: 'shadow-emerald-500/20' },
];

const DomainSelection = () => {
    const navigate = useNavigate();
    const { showLoader, hideLoader } = useLoading();

    const handleDomainSelect = (domainId: string) => {
        showLoader();
        localStorage.removeItem('assessment_session_id'); // Clear stale session Before starting new one
        setTimeout(() => {
            hideLoader();
            navigate(`/assessment/question/${domainId}/1`);
        }, 1200);
    };

    return (
        <div className="w-full flex flex-col items-center py-10 px-6 relative bg-[var(--bg-primary)]">
            {/* Minimal Background ambience */}
            <div className="fixed inset-0 pointer-events-none">
                <div className="absolute top-0 right-0 w-[40%] h-[40%] bg-indigo-500/5 blur-[120px] rounded-full" />
            </div>

            <div className="text-center mb-16 relative z-10 animate-fade-in">

                <h1 className="text-3xl md:text-4xl font-semibold text-[var(--text-primary)] mb-4 tracking-tight">
                    Select Specialization
                </h1>
                <p className="text-[var(--text-secondary)] text-[14px] leading-relaxed max-w-[400px] mx-auto font-normal">
                    Choose the diagnostic path to begin your secure, proctored assessment.
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 w-full max-w-6xl relative z-10 animate-fade-in [animation-delay:100ms]">
                {domains.map((domain) => (
                    <button
                        key={domain.id}
                        onClick={() => handleDomainSelect(domain.id)}
                        className={`group relative text-left p-10 rounded-[2.5rem] bg-[var(--bg-secondary)] border border-[var(--glass-border)] hover:border-indigo-500/30 transition-all duration-500 flex flex-col hover:-translate-y-2 hover:shadow-[0_40px_80px_-15px_rgba(0,0,0,0.3)] active:scale-95 overflow-hidden`}
                    >
                        {/* Decorative background gradient glow */}
                        <div className={`absolute -top-10 -right-10 w-32 h-32 bg-gradient-to-br ${domain.color} blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700`} />
                        <div className={`w-14 h-14 rounded-[1.25rem] bg-white/5 flex items-center justify-center text-indigo-400 mb-8 border border-white/5 group-hover:bg-indigo-500 group-hover:text-white transition-all duration-500 shadow-xl ${domain.glow}`}>
                            {React.cloneElement(domain.icon, { size: 24, strokeWidth: 1.5 })}
                        </div>

                        <h3 className="text-[19px] font-medium text-[var(--text-primary)] mb-3 tracking-tight transition-colors">
                            {domain.name}
                        </h3>
                        <p className="text-[var(--text-secondary)] text-[14px] leading-relaxed font-normal transition-opacity">
                            {domain.description}
                        </p>

                        <div className="mt-10 flex items-center gap-2 text-[11px] font-medium text-indigo-400 opacity-60 group-hover:opacity-100 uppercase tracking-[0.2em] transition-all">
                            Initialize Module <ChevronRight size={12} strokeWidth={2.5} className="group-hover:translate-x-1 transition-transform" />
                        </div>
                    </button>
                ))}
            </div>


        </div>
    );
};

export default DomainSelection;
