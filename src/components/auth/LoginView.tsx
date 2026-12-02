import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Loader2 } from 'lucide-react';
import { MirrorIcon } from '../common/MirrorIcon';
import { useAuth } from '../../context/AuthContext';

export function LoginView() {
  const { signInWithGoogle } = useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const error = err as Error;
      setErrorMsg(error.message || 'Failed to initialize Google authentication');
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-[#ff5864] selection:text-white">
      {/* Top Brand Header matching the app shell */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 bg-white/90 backdrop-blur-md shadow-xs">
        <div className="max-w-md sm:max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center space-x-2.5 select-none">
            <MirrorIcon className="w-7 h-7" useGradient aria-hidden="true" />
            <span className="font-[family-name:var(--font-display)] font-bold text-lg tracking-tight bg-gradient-to-r from-[#fd297b] via-[#ff5864] to-[#ff655b] bg-clip-text text-transparent">
              Kannadi
            </span>
          </div>

          <span lang="ml" className="text-xs font-medium text-slate-400">
            കണ്ണാടി
          </span>
        </div>
      </header>

      {/* Centered Card */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="w-full max-w-md bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-xl shadow-slate-200/60 text-center space-y-6"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50/80 border border-rose-100 flex items-center justify-center shrink-0">
                <MirrorIcon className="w-7 h-7" useGradient aria-hidden="true" />
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight bg-gradient-to-r from-[#fd297b] via-[#ff5864] to-[#ff655b] bg-clip-text text-transparent">
                Kannadi
              </h1>
            </div>

            <div className="space-y-2">
              <p className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
                Find the Campus Icon
              </p>
              <p className="text-sm text-slate-500 leading-relaxed text-pretty max-w-xs mx-auto">
                Head-to-head peer matchups. Vote for your favourites and follow the live campus leaderboard.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-xs text-left"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={isSigningIn}
            className="w-full min-h-12 py-3.5 px-5 rounded-2xl bg-white hover:bg-slate-50 text-slate-900 font-display font-bold text-sm transition border border-slate-200 shadow-sm hover:shadow-md flex items-center justify-center gap-3 cursor-pointer active:scale-[0.99] disabled:opacity-75 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#ff5864] focus-visible:outline-offset-2"
          >
            {isSigningIn ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#ff5864]" aria-hidden="true" />
                <span>Connecting with Google...</span>
              </>
            ) : (
              <>
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Sign in with Google</span>
                <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </>
            )}
          </button>
        </motion.div>
      </main>

      {/* Minimal Footer */}
      <footer className="py-5 text-center text-xs text-slate-400">
        Kannadi &copy; {new Date().getFullYear()}
      </footer>
    </div>
  );
}
