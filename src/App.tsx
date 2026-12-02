import { useState, useRef, useEffect } from "react";
import { Trophy, User as UserIcon, Shield, Loader2 } from "lucide-react";
import { MirrorIcon } from "./components/common/MirrorIcon";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LoginView } from "./components/auth/LoginView";
import { TermsAgreement } from "./components/onboarding/TermsAgreement";
import { ProfileSetup } from "./components/onboarding/ProfileSetup";
import { ArenaView } from "./components/arena/ArenaView";
import { LeaderboardView } from "./components/leaderboard/LeaderboardView";
import { ProfileView } from "./components/profile/ProfileView";
import { AdminDashboard } from "./components/admin/AdminDashboard";

type Tab = "arena" | "leaderboard" | "profile" | "admin";

function AppContent() {
  const { user, profile, loading, termsAcceptedSession } = useAuth();
  // Default primary screen is the Matchup Arena!
  const [activeTab, setActiveTab] = useState<Tab>("arena");
  const mainRef = useRef<HTMLElement>(null);

  // Reset scroll position when switching tabs so the next view starts at the top
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  // 1. Initial Authentication & Profile Loading
  if (loading) {
    return (
      <div className="min-h-dvh h-dvh bg-slate-50 flex flex-col items-center justify-center space-y-4">
        <div className="animate-pulse flex items-center justify-center">
          <MirrorIcon className="w-14 h-14" useGradient />
        </div>
        <div className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-brand" />
          <span>Entering Kannadi...</span>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated -> Show Login Landing
  if (!user) {
    return <LoginView />;
  }

  // 3. Authenticated but Incomplete Profile -> Funnel through Onboarding
  if (!profile) {
    if (!termsAcceptedSession) {
      return <TermsAgreement />;
    }
    return <ProfileSetup />;
  }

  // 4. Authenticated & Profile Active -> Main App Shell with Bottom Navigation
  return (
    <div className="min-h-dvh h-dvh bg-slate-50 text-slate-900 flex flex-col overflow-hidden selection:bg-brand selection:text-white">
      {/* Top Brand Header */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 bg-white/90 backdrop-blur-md shadow-xs">
        <div className="max-w-md sm:max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
          <div
            onClick={() => setActiveTab("arena")}
            className="flex items-center space-x-2.5 cursor-pointer select-none"
          >
            <MirrorIcon className="w-7 h-7" useGradient />
            <span className="font-display font-bold text-lg tracking-tight bg-linear-to-r from-brand-start via-brand-mid to-brand-end bg-clip-text text-transparent">
              Kannadi
            </span>
          </div>

          {profile.is_admin && (
            <div className="flex items-center space-x-2">
              <span className="px-2 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-brand text-[10px] font-bold uppercase tracking-wider">
                Admin
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Main Viewport Content Area */}
      <main
        ref={mainRef}
        className={`flex-1 min-h-0 flex flex-col w-full ${activeTab === "arena" ? "overflow-hidden" : "overflow-y-auto"}`}
      >
        {activeTab === "arena" && (
          <ArenaView onViewLeaderboard={() => setActiveTab("leaderboard")} />
        )}

        {activeTab === "leaderboard" && <LeaderboardView />}

        {activeTab === "profile" && <ProfileView />}

        {activeTab === "admin" && profile.is_admin && <AdminDashboard />}
      </main>

      {/* Persistent Bottom Navigation Bar */}
      <nav className="shrink-0 z-40 bg-white/95 border-t border-slate-200/80 backdrop-blur-xl safe-area-pb shadow-lg shadow-slate-300/40 font-display">
        <div className="max-w-md mx-auto px-6 h-16 flex items-center justify-around">
          {/* Tab 1: Booth */}
          <button
            onClick={() => setActiveTab("arena")}
            className={`flex flex-col items-center justify-center space-y-1 transition cursor-pointer ${
              activeTab === "arena"
                ? "text-brand scale-105"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <MirrorIcon className="w-6 h-6" />
            <span className="text-[10px] font-bold">Booth</span>
          </button>

          {/* Tab 2: Leaderboard */}
          <button
            onClick={() => setActiveTab("leaderboard")}
            className={`flex flex-col items-center justify-center space-y-1 transition cursor-pointer ${
              activeTab === "leaderboard"
                ? "text-amber-500 scale-105"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <Trophy className="w-6 h-6" />
            <span className="text-[10px] font-bold">Leaderboard</span>
          </button>

          {/* Tab 3: Profile */}
          <button
            onClick={() => setActiveTab("profile")}
            className={`flex flex-col items-center justify-center space-y-1 transition cursor-pointer ${
              activeTab === "profile"
                ? "text-slate-900 scale-105 font-bold"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <UserIcon className="w-6 h-6" />
            <span className="text-[10px] font-bold">Profile</span>
          </button>

          {/* Tab 4: Admin (if admin) */}
          {profile.is_admin && (
            <button
              onClick={() => setActiveTab("admin")}
              className={`flex flex-col items-center justify-center space-y-1 transition cursor-pointer ${
                activeTab === "admin"
                  ? "text-brand-600 scale-105"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              <Shield className="w-6 h-6" />
              <span className="text-[10px] font-extrabold">Admin</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
