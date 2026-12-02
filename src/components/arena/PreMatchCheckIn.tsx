import { motion } from "framer-motion";
import { Crown, ArrowRight } from "lucide-react";
import { MirrorIcon } from "../common/MirrorIcon";
import type { MatchupCandidate } from "../../types";

interface PreMatchCheckInProps {
  maxRounds: number;
  todayRoundsPlayed: number;
  hasSavedSession?: boolean;
  savedFavorite: MatchupCandidate | null;
  onStart: () => void;
}

export function PreMatchCheckIn({
  maxRounds,
  todayRoundsPlayed,
  hasSavedSession = false,
  savedFavorite,
  onStart,
}: PreMatchCheckInProps) {
  const isResuming =
    (todayRoundsPlayed > 0 || hasSavedSession) && todayRoundsPlayed < maxRounds;
  const remainingRounds = Math.max(1, maxRounds - todayRoundsPlayed);

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="w-full max-w-sm mx-auto"
    >
      <div className="relative bg-white border border-slate-200/90 rounded-4xl p-6 sm:p-8 shadow-xl shadow-slate-200/60 flex flex-col items-center text-center gap-5">
        {/* Date Pill */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50/80 border border-rose-100 text-[#ff5864] text-[11px] font-bold tracking-wide uppercase whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#ff5864] animate-pulse shrink-0" />
          <span>{todayLabel}</span>
        </div>

        {/* Stylistic Mirror Emblem */}
        <div className="relative flex items-center justify-center my-1">
          <div
            aria-hidden="true"
            className="absolute -inset-4 rounded-full bg-linear-to-tr from-[#fd297b]/20 via-[#ff5864]/15 to-amber-300/20 blur-xl pointer-events-none"
          />
          <div className="relative w-16 h-16 rounded-3xl bg-slate-50 border border-slate-100 shadow-sm flex items-center justify-center">
            <MirrorIcon className="w-9 h-9" useGradient />
          </div>
        </div>

        {/* Title & Quota Info */}
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isResuming ? "Continue Today’s Match" : "Today’s Matchup"}
          </h1>
          <p className="text-xs text-slate-500 font-medium leading-relaxed text-balance max-w-[28ch] mx-auto">
            {isResuming ? (
              <>
                <span className="font-mono font-bold text-slate-700">
                  {remainingRounds}
                </span>{" "}
                of <span className="font-mono">{maxRounds}</span> rounds
                remaining in today&apos;s session.
              </>
            ) : (
              <>
                <span className="block">One session per day</span>
                <span className="block">
                  <span className="font-mono font-bold text-slate-700">
                    {maxRounds}
                  </span>{" "}
                  rounds to crown your favourite
                </span>
              </>
            )}
          </p>
        </div>

        {/* Persisted Personal Favourite Preview */}
        {savedFavorite && (
          <div className="w-full p-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex items-center gap-3 text-left">
            <img
              src={savedFavorite.photo_url}
              alt={savedFavorite.name}
              className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 shadow-xs"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-600">
                <Crown className="w-3 h-3 shrink-0" strokeWidth={2.5} />
                <span className="truncate">Your Current Favourite</span>
              </div>
              <p className="text-sm font-bold text-slate-900 truncate">
                {savedFavorite.name}
              </p>
              {savedFavorite.department && (
                <p className="text-[11px] text-slate-500 truncate">
                  {savedFavorite.department}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Primary Start CTA */}
        <button
          type="button"
          onClick={onStart}
          className="w-full min-h-12 py-3.5 px-5 rounded-2xl bg-linear-to-r from-[#fd297b] via-[#ff5864] to-[#ff655b] hover:opacity-95 text-white font-extrabold text-sm transition shadow-lg shadow-rose-500/25 flex items-center justify-center gap-2 cursor-pointer active:scale-98 focus-visible:outline-2 focus-visible:outline-[#ff5864] focus-visible:outline-offset-2"
        >
          <span>{isResuming ? "Resume Voting" : "Enter Voting Booth"}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        {/* Interaction Hint */}
        <p className="text-[11px] font-medium text-slate-400">
          Slide crown or double-tap a card to vote
        </p>
      </div>
    </motion.div>
  );
}
