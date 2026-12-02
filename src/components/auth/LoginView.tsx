import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  Crown,
  Lock,
  ShieldCheck,
  Trophy,
  UserCheck,
} from "lucide-react";
import { MirrorIcon } from "../common/MirrorIcon";
import { useAuth } from "../../context/AuthContext";
import { GoogleSignInButton } from "./GoogleSignInButton";

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Enter the Race",
    description:
      "Sign in with Google and set up your campus profile with your real photo and admission no.",
    icon: UserCheck,
  },
  {
    step: "02",
    title: "Pick Your Favourite",
    description:
      "Vote in fast King-of-the-Hill matchups where winners stay on to face the next challenger.",
    icon: Crown,
  },
  {
    step: "03",
    title: "Follow the Ranks",
    description:
      "Every head-to-head vote updates live Elo ratings on the campus leaderboard.",
    icon: Trophy,
  },
];

const TRUST_PILLARS = [
  {
    title: "Opt-in & real profiles",
    description:
      "Only verified, opted-in students appear in matchups. Upload your own photo to join.",
    icon: CheckCircle2,
  },
  {
    title: "Permanent entry",
    description:
      "Participation is strictly opt-in and irrevocable once your profile is registered.",
    icon: Lock,
  },
  {
    title: "Moderated fair play",
    description:
      "Server-side Elo matchmaking and admin moderation protect against spam or impersonation.",
    icon: ShieldCheck,
  },
];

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
      setErrorMsg(
        error.message || "Failed to initialize Google authentication",
      );
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-[#ff5864] selection:text-white">
      {/* Sticky Top Brand Header */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 bg-white/90 backdrop-blur-md shadow-xs">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5 select-none">
            <MirrorIcon
              className="w-7 h-7 shrink-0"
              useGradient
              aria-hidden="true"
            />
            <span className="font-display font-bold text-lg tracking-tight bg-linear-to-r from-[#fd297b] via-[#ff5864] to-[#ff655b] bg-clip-text text-transparent">
              Kannadi
            </span>
          </div>

          <GoogleSignInButton
            isSigningIn={isSigningIn}
            onSignIn={handleSignIn}
            size="compact"
          />
        </div>
      </header>

      <main className="flex-1">
        {/* Section 1: Mobile-First Hero */}
        <section className="max-w-4xl mx-auto px-4 py-12 sm:py-16">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
            className="max-w-xl mx-auto space-y-8 text-center"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-200/80 text-[#ff5864] text-xs font-bold">
              <MirrorIcon
                className="w-3.5 h-3.5"
                useGradient
                aria-hidden="true"
              />
              <span>The Campus Mirror</span>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.25] text-slate-900">
                The Hunt for the
                <span className="block bg-linear-to-r from-[#fd297b] via-[#ff5864] to-[#ff655b] bg-clip-text text-transparent">
                  Campus Icon
                </span>
                of GPMGCM
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-md mx-auto">
                Head-to-head peer matchups. Vote for your favourites and follow
                the live campus leaderboard.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-xs text-left max-w-sm mx-auto"
              >
                {errorMsg}
              </div>
            )}

            <div className="max-w-sm mx-auto pt-1">
              <GoogleSignInButton
                isSigningIn={isSigningIn}
                onSignIn={handleSignIn}
                variant="gradient"
              />
            </div>
          </motion.div>
        </section>

        {/* Section 2: How Kannadi Works */}
        <section className="max-w-4xl mx-auto px-4 py-8 sm:py-12 border-t border-slate-200/70">
          <div className="space-y-6">
            <div className="text-center md:text-left space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                How Kannadi works
              </h2>
              <p className="text-sm text-slate-500">
                Three quick steps from sign-in to the leaderboard.
              </p>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {HOW_IT_WORKS_STEPS.map(
                ({ step, title, description, icon: Icon }) => (
                  <li
                    key={step}
                    className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-[#ff5864]">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-300">
                        {step}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {title}
                      </h3>
                      <p className="text-sm text-slate-500 leading-relaxed">
                        {description}
                      </p>
                    </div>
                  </li>
                ),
              )}
            </ol>
          </div>
        </section>

        {/* Section 3: Trust & Community Rules */}
        <section className="max-w-4xl mx-auto px-4 py-8 sm:py-10">
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Built for fair campus play
              </h2>
              <p className="text-sm text-slate-500">
                Clear rules before you enter the arena.
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2 border-t border-slate-100">
              {TRUST_PILLARS.map(({ title, description, icon: Icon }) => (
                <li key={title} className="flex items-start gap-3">
                  <Icon
                    className="w-5 h-5 text-[#ff5864] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      {title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 4: Bottom CTA */}
        <section className="max-w-4xl mx-auto px-4 pt-2 pb-12">
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-xl shadow-slate-200/60 text-center space-y-5">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Ready to step into the booth?
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Sign in with your Google account to start your first matchup.
              </p>
            </div>

            <div className="max-w-sm mx-auto">
              <GoogleSignInButton
                isSigningIn={isSigningIn}
                onSignIn={handleSignIn}
                variant="primary"
              />
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/70 py-5 px-4 text-center text-xs text-slate-400">
        <span>Kannadi &copy; {new Date().getFullYear()}</span>
      </footer>
    </div>
  );
}
