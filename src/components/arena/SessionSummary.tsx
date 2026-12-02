import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { Crown, Trophy, CalendarCheck2 } from "lucide-react";
import type { MatchupCandidate } from "../../types";

interface SessionSummaryProps {
  winner: MatchupCandidate | null;
  celebrate?: boolean;
  statusTitle?: string;
  statusSubtitle?: string;
  onViewLeaderboard?: () => void;
}

export function SessionSummary({
  winner,
  celebrate = false,
  statusTitle = "Today's session complete",
  statusSubtitle = 'Come back tomorrow',
  onViewLeaderboard,
}: SessionSummaryProps) {
  const hasFiredRef = useRef<boolean>(false);

  useEffect(() => {
    if (celebrate && !hasFiredRef.current) {
      hasFiredRef.current = true;
      const styles = getComputedStyle(document.documentElement);
      const brandColors = [
        styles.getPropertyValue('--color-brand-start').trim(),
        styles.getPropertyValue('--color-brand-mid').trim(),
        styles.getPropertyValue('--color-brand-end').trim(),
      ].filter(Boolean);
      confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.55 },
        colors: [...brandColors, '#f59e0b', '#fbbf24'],
        disableForReducedMotion: true,
      });
    }
  }, [celebrate]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="w-full max-w-xs sm:max-w-sm mx-auto flex flex-col items-center gap-4 py-2"
    >
      {/* Crown Flair Pill */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.3 }}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-linear-to-r from-amber-400/15 via-brand/15 to-brand-start/15 border border-brand/30 text-brand text-xs font-extrabold tracking-wide uppercase shadow-sm whitespace-nowrap"
      >
        <Crown
          className="w-3.5 h-3.5 text-amber-500 shrink-0"
          strokeWidth={2.5}
        />
        <span>Your Personal Favourite</span>
      </motion.div>

      {/* Spotlight Winner Card */}
      {winner ? (
        <div className="relative w-full">
          {/* Soft ambient glow behind card */}
          <div
            aria-hidden="true"
            className="absolute -inset-3 rounded-[36px] bg-linear-to-tr from-brand-start/25 via-brand-mid/20 to-amber-400/25 blur-2xl pointer-events-none"
          />

          {/* Floating Crown Emoji */}
          <motion.div
            initial={{ scale: 0, rotate: -18 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{
              type: "spring",
              stiffness: 360,
              damping: 18,
              delay: 0.15,
            }}
            aria-hidden="true"
            className="absolute -top-5 left-1/2 -translate-x-1/2 z-20 text-4xl sm:text-5xl drop-shadow-[0_6px_14px_rgba(0,0,0,0.25)] select-none pointer-events-none"
          >
            👑
          </motion.div>

          <div className="relative w-full aspect-square rounded-[28px] overflow-hidden border-2 border-brand/70 ring-4 ring-brand-500/15 shadow-2xl shadow-brand-500/20 bg-slate-900">
            <img
              src={winner.photo_url}
              alt={winner.name}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 h-36 bg-linear-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />
            <div className="absolute bottom-0 inset-x-0 p-5 text-left space-y-0.5 pointer-events-none">
              <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight drop-shadow truncate">
                {winner.name}
              </h2>
              {winner.department && (
                <p className="text-xs text-slate-200 drop-shadow truncate">
                  {winner.department}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full p-6 rounded-[28px] bg-white border border-slate-200 shadow-lg text-center space-y-2">
          <CalendarCheck2 className="w-8 h-8 text-brand mx-auto" />
          <p className="text-sm font-bold text-slate-900">Session Complete</p>
          <p className="text-xs text-slate-500">
            Your daily votes have been recorded.
          </p>
        </div>
      )}

      {/* Bottom Leaderboard Button */}
      {onViewLeaderboard && (
        <button
          type="button"
          onClick={onViewLeaderboard}
          className="w-full min-h-12 py-3.5 px-5 rounded-2xl bg-linear-to-r from-brand-start via-brand-mid to-brand-end hover:opacity-95 text-white font-extrabold text-sm transition shadow-xl shadow-brand-500/25 flex items-center justify-center gap-2 cursor-pointer active:scale-98 focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2"
        >
          <Trophy className="w-4 h-4" />
          <span>View Leaderboard</span>
        </button>
      )}

      {/* Daily Quota / Pool Status Notice */}
      <div className="flex flex-col items-center gap-0.5 text-[11px] text-slate-500 text-center leading-snug px-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
          <CalendarCheck2 className="w-3.5 h-3.5 text-slate-800 shrink-0" aria-hidden="true" />
          <span>{statusTitle}</span>
        </span>
        {statusSubtitle && <span className="font-medium text-slate-500">{statusSubtitle}</span>}
      </div>
    </motion.div>
  );
}
