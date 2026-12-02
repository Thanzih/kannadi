import { useId, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export function TermsAgreement() {
  const { user, signOut, setTermsAcceptedSession } = useAuth();
  const [hasAgreed, setHasAgreed] = useState(false);
  const headingId = useId();
  const agreeId = useId();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAgreed) return;
    setTermsAcceptedSession(true);
  };

  return (
    <div className="min-h-svh bg-[#f8fafc] text-slate-900 flex flex-col justify-center items-center px-4 py-10 font-sans">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-md bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-xl shadow-slate-200/60"
      >
        <form
          onSubmit={handleSubmit}
          aria-labelledby={headingId}
          className="space-y-6"
        >
          {/* Header */}
          <div className="space-y-1.5">
            <h1
              id={headingId}
              className="text-2xl font-bold text-slate-900 tracking-tight"
            >
              Before you enter
            </h1>
            {user?.email && (
              <p className="text-xs text-slate-500">
                Signed in as{" "}
                <span className="font-semibold text-slate-700">
                  {user.email}
                </span>
              </p>
            )}
          </div>

          {/* Concise Rules */}
          <ul className="space-y-4 text-slate-600 border-y border-slate-100 py-5">
            <li className="flex items-start gap-3">
              <CheckCircle2
                className="w-4 h-4 text-[#ff5864] shrink-0 mt-1"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <strong className="block font-display text-base text-slate-900 font-semibold leading-6">
                  Real photo required
                </strong>
                <span className="block text-sm">
                  Upload your own photo and admission no. to vote.
                </span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <Lock
                className="w-4 h-4 text-[#ff5864] shrink-0 mt-1"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <strong className="block font-display text-base text-slate-900 font-semibold leading-6">
                  Permanent entry
                </strong>
                <span className="block text-sm">
                  Once registered, your profile cannot be deleted or withdrawn
                  later.
                </span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck
                className="w-4 h-4 text-[#ff5864] shrink-0 mt-1"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <strong className="block font-display text-base text-slate-900 font-semibold leading-6">
                  Fair play
                </strong>
                <span className="block text-sm">
                  Impersonation or automated voting will be removed.
                </span>
              </div>
            </li>
          </ul>

          {/* Agreement Checkbox */}
          <div className="flex items-start gap-3">
            <input
              id={agreeId}
              name="agree"
              type="checkbox"
              checked={hasAgreed}
              onChange={(e) => setHasAgreed(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded border-slate-300 accent-[#ff5864] cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#ff5864] focus-visible:outline-offset-2"
            />
            <label
              htmlFor={agreeId}
              className="text-xs sm:text-sm text-slate-600 leading-snug cursor-pointer select-none"
            >
              I understand the rules and agree that my entry is{" "}
              <strong className="text-slate-900 font-semibold">
                permanent and irrevocable
              </strong>
              .
            </label>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={signOut}
              className="min-h-12 px-5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-400 focus-visible:outline-offset-2"
            >
              Decline
            </button>

            <button
              type="submit"
              disabled={!hasAgreed}
              className={`flex-1 min-h-12 px-5 rounded-2xl font-display text-xs sm:text-sm font-bold transition flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-[#ff5864] focus-visible:outline-offset-2 ${
                hasAgreed
                  ? "bg-gradient-to-r from-[#fd297b] via-[#ff5864] to-[#ff655b] hover:opacity-95 text-white shadow-lg shadow-[#ff5864]/25 cursor-pointer"
                  : "bg-slate-100 text-slate-400 cursor-not-allowed"
              }`}
            >
              <span>Accept & Continue</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
