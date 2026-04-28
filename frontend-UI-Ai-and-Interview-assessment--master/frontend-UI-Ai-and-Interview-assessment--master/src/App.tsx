import { useState, useEffect, Component } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import './App.css';
import InterviewDashboard from './components/InterviewDashboard';
import Auth from './components/Auth';
import InterviewInstructions from './components/InterviewInstructions';
import AssessmentSuccess from './assessment/AssessmentSuccess';
import type { User } from './services/authService';

// Assessment Imports
import DomainSelection from './assessment/DomainSelection';
import QuestionPage from './assessment/QuestionPage';
import { LoadingProvider } from './context/LoadingContext';
import { ThemeProvider } from './context/ThemeContext';
import { Sun } from 'lucide-react';

// ── Error Boundary: prevents white/black screen crashes ──────────────────────
class DashboardErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, errorMsg: err.message };
  }
  componentDidCatch(err: Error, info: any) {
    console.error('[ErrorBoundary] Dashboard crashed:', err, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[var(--bg-primary)] p-8">
          <div className="max-w-md w-full bg-slate-900 border border-red-500/20 rounded-2xl p-8 text-center">
            <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">⚠️</span>
            </div>
            <h2 className="text-xl font-bold text-white mb-2">Assessment Error</h2>
            <p className="text-slate-400 text-sm mb-6">{this.state.errorMsg || 'An unexpected error occurred.'}</p>
            <button
              onClick={() => { this.setState({ hasError: false, errorMsg: '' }); window.location.reload(); }}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl transition-all"
            >
              Reload & Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ThemeToggle() {
  return (
    <button className="fixed top-6 right-6 z-[100] w-10 h-10 rounded-full bg-white/5 backdrop-blur-xl border border-white/10 hover:border-indigo-500/30 transition-all duration-300 group shadow-2xl active:scale-90 flex items-center justify-center">
       <Sun className="w-4 h-4 text-amber-400" />
    </button>
  );
}

function AppContent() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [hasSeenInstructions, setHasSeenInstructions] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[var(--bg-primary)]">
        <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="App">
      <ThemeToggle />
      <Routes>
        {/* Auth & Instructions Flow */}
        <Route
          path="/"
          element={
            !user ? (
              <Auth onSuccess={(userData) => setUser(userData)} />
            ) : !hasSeenInstructions ? (
              <InterviewInstructions onComplete={() => setHasSeenInstructions(true)} />
            ) : (
              <Navigate to="/assessment/domain" replace />
            )
          }
        />

        {/* Domain Selection (Standalone) */}
        <Route
          path="/assessment/domain"
          element={user && hasSeenInstructions ? <DomainSelection /> : <Navigate to="/" replace />}
        />

        {/* Assessment Session (Dashboard + Camera) — wrapped in ErrorBoundary */}
        <Route
          path="/assessment/question/:domain/:index"
          element={
            user && hasSeenInstructions ? (
              <DashboardErrorBoundary>
                <div className="flex-1 w-full flex flex-col min-h-screen bg-[var(--bg-primary)]">
                  <InterviewDashboard onEnd={() => navigate('/assessment/success')} />
                </div>
              </DashboardErrorBoundary>
            ) : (
              <Navigate to="/" replace />
            )
          }
        >
          <Route index element={<QuestionPage />} />
        </Route>

        {/* Assessment Success Screen */}
        <Route
          path="/assessment/success"
          element={user ? <AssessmentSuccess /> : <Navigate to="/" replace />}
        />

        {/* Catch-all redirect */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <LoadingProvider>
        <BrowserRouter>
          <AppContent />
        </BrowserRouter>
      </LoadingProvider>
    </ThemeProvider>
  );
}

export default App;
