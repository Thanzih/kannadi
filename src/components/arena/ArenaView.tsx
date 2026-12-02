import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, Users, Share2, Check } from "lucide-react";
import { MirrorIcon } from "../common/MirrorIcon";
import { useMatchup } from "../../hooks/useMatchup";
import { MatchupCard } from "./MatchupCard";
import { SessionSummary } from "./SessionSummary";
import { PreMatchCheckIn } from "./PreMatchCheckIn";
import { VoteSlider, type VoteSliderHandle } from "./VoteSlider";

interface ArenaViewProps {
  onExit?: () => void;
  onViewLeaderboard?: () => void;
}

export function ArenaView({ onViewLeaderboard }: ArenaViewProps) {
  const {
    phase,
    currentRound,
    maxRounds,
    todayRoundsPlayed,
    candidateA,
    candidateB,
    lastWinnerSlot,
    finalWinner,
    savedFavorite,
    hasSavedSession,
    isLoading,
    isVoting,
    isComplete,
    insufficientParticipants,
    isExhausted,
    startSession,
    handleVote,
  } = useMatchup(10);

  const [isLargeScreen, setIsLargeScreen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : false,
  );
  const [previewTarget, setPreviewTarget] = useState<"A" | "B" | null>(null);
  const [inviteCopied, setInviteCopied] = useState<boolean>(false);
  const copyTimeoutRef = useRef<number | null>(null);
  const voteSliderRef = useRef<VoteSliderHandle>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  // Track whether the user completed a live session in this view so confetti fires once
  const wasPlayingRef = useRef<boolean>(false);
  const [justCompleted, setJustCompleted] = useState<boolean>(false);

  useEffect(() => {
    if (phase === "playing") {
      wasPlayingRef.current = true;
    } else if (phase === "complete" && wasPlayingRef.current) {
      wasPlayingRef.current = false;
      setJustCompleted(true);
    } else if (phase === "pre-match") {
      wasPlayingRef.current = false;
      setJustCompleted(false);
    }
  }, [phase]);

  const handlePreviewChange = useCallback((target: "A" | "B" | null) => {
    setPreviewTarget(target);
  }, []);

  useEffect(() => {
    const handleResize = () => setIsLargeScreen(window.innerWidth >= 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const progressPercent = Math.min(
    100,
    Math.round(((currentRound - 1) / maxRounds) * 100),
  );

  const isDuelActive =
    !isLoading && phase === "playing" && Boolean(candidateA && candidateB);

  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [phase, isComplete, isExhausted]);

  return (
    <div
      ref={containerRef}
      className={`flex-1 min-h-0 h-full w-full max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col gap-3 sm:gap-4 selection:bg-brand selection:text-white ${
        isDuelActive
          ? "overflow-hidden overscroll-none"
          : "overflow-y-auto"
      }`}
    >
      {/* Centered Tagline & Progress Header (only during active duel) */}
      {phase === "playing" && (
        <>
          <h1 className="text-center font-bold text-xl sm:text-2xl tracking-tight text-slate-900 shrink-0">
            Pick Your Favourite
          </h1>

          <div className="w-full max-w-xl mx-auto space-y-1.5 shrink-0">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 px-0.5">
              <span className="flex items-center space-x-1.5 text-slate-600 shrink-0">
                <span className="text-slate-400 font-medium">Round</span>
                <strong className="text-slate-900 font-mono text-xs">
                  {currentRound}
                </strong>
                <span className="text-slate-400">/</span>
                <span className="font-mono text-slate-600">{maxRounds}</span>
              </span>

              <span className="text-[11px] text-slate-400 font-medium text-right truncate">
                Slide crown or double-tap
              </span>
            </div>

            <div className="w-full h-1.5 rounded-full overflow-hidden bg-slate-200/80">
              <motion.div
                className="h-full rounded-full bg-linear-to-r from-brand-start to-brand-mid"
                initial={{ width: 0 }}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.35, ease: "easeOut" }}
              />
            </div>
          </div>
        </>
      )}

      {/* Main Viewport */}
      <div
        className={`flex-1 flex flex-col items-center w-full ${
          isDuelActive
            ? "min-h-0 justify-center my-auto overflow-hidden"
            : "my-auto justify-center"
        }`}
      >
        {/* Loading State */}
        {(isLoading || phase === "checking") && (
          <div className="py-20 flex flex-col items-center space-y-4">
            <div className="animate-pulse flex items-center justify-center">
              <MirrorIcon className="w-14 h-14" useGradient />
            </div>
            <div className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
              <Loader2 className="w-4 h-4 animate-spin text-brand" />
              <span>
                {phase === "playing"
                  ? "Fetching campus matchup..."
                  : "Loading booth..."}
              </span>
            </div>
          </div>
        )}

        {/* Pre-Match Daily Check-In Screen */}
        {!isLoading && phase === "pre-match" && (
          <PreMatchCheckIn
            maxRounds={maxRounds}
            todayRoundsPlayed={todayRoundsPlayed}
            hasSavedSession={hasSavedSession}
            savedFavorite={savedFavorite}
            onStart={startSession}
          />
        )}

        {/* Insufficient Participants Empty State */}
        {!isLoading && insufficientParticipants && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md mx-auto text-center p-6 sm:p-8 rounded-[28px] bg-white border border-slate-200 shadow-xl shadow-slate-200/60 space-y-4 sm:space-y-5"
          >
            <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-3xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand">
              <Users className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                Need More Candidates
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Voting requires at least 2 active student profiles in the
                database. Invite your college peers to join!
              </p>
            </div>
            <div className="pt-2">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(window.location.origin);
                    setInviteCopied(true);
                    if (copyTimeoutRef.current !== null) {
                      window.clearTimeout(copyTimeoutRef.current);
                    }
                    copyTimeoutRef.current = window.setTimeout(() => {
                      setInviteCopied(false);
                    }, 2000);
                  } catch (err) {
                    console.error("Failed to copy invite link:", err);
                  }
                }}
                className="w-full py-3 sm:py-3.5 px-4 rounded-2xl bg-linear-to-r from-brand-start via-brand-mid to-brand-end hover:opacity-95 text-white font-extrabold text-xs transition flex items-center justify-center space-x-2 cursor-pointer shadow-lg shadow-brand-500/25 active:scale-98"
              >
                {inviteCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Invite Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Copy Invite Link</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        )}

        {/* Session Complete or All Candidates Evaluated Screen */}
        {!isLoading && (isComplete || isExhausted) && (
          <SessionSummary
            winner={finalWinner || savedFavorite}
            celebrate={justCompleted}
            statusTitle={
              isExhausted ? "All current campus profiles evaluated" : undefined
            }
            statusSubtitle={
              isExhausted ? "Check back when new peers join" : undefined
            }
            onViewLeaderboard={onViewLeaderboard}
          />
        )}

        {/* Matchup Duel Cards + Crown Vote Slider */}
        {!isLoading && phase === "playing" && candidateA && candidateB && (
          <div className="w-full flex-1 min-h-0 flex flex-row md:flex-col gap-3 md:gap-6 items-center justify-center max-w-md md:max-w-2xl">
            <div className="h-full md:h-auto w-auto md:w-full flex flex-col md:grid md:grid-cols-2 gap-3 md:gap-6 items-center justify-center min-w-0">
              {/* Slot A */}
              <div className="relative h-[calc((100%-12px)/2)] md:h-auto w-auto md:w-full max-w-full aspect-square rounded-2xl sm:rounded-[28px] overflow-hidden bg-slate-100 shadow-md shrink-0">
                <AnimatePresence mode="popLayout" initial={false}>
                  <MatchupCard
                    key={candidateA.id}
                    candidate={candidateA}
                    slot="A"
                    isLargeScreen={isLargeScreen}
                    isWinner={lastWinnerSlot === "A"}
                    isTargeted={previewTarget === "A"}
                    onSelect={() => voteSliderRef.current?.triggerVote("A")}
                    disabled={isVoting}
                  />
                </AnimatePresence>
              </div>

              {/* Slot B */}
              <div className="relative h-[calc((100%-12px)/2)] md:h-auto w-auto md:w-full max-w-full aspect-square rounded-2xl sm:rounded-[28px] overflow-hidden bg-slate-100 shadow-md shrink-0">
                <AnimatePresence mode="popLayout" initial={false}>
                  <MatchupCard
                    key={candidateB.id}
                    candidate={candidateB}
                    slot="B"
                    isLargeScreen={isLargeScreen}
                    isWinner={lastWinnerSlot === "B"}
                    isTargeted={previewTarget === "B"}
                    onSelect={() => voteSliderRef.current?.triggerVote("B")}
                    disabled={isVoting}
                  />
                </AnimatePresence>
              </div>
            </div>

            {/* Crown Vote Slider */}
            <VoteSlider
              ref={voteSliderRef}
              orientation={isLargeScreen ? "horizontal" : "vertical"}
              onVote={handleVote}
              onPreviewChange={handlePreviewChange}
              disabled={isVoting}
              candidateAName={candidateA.name}
              candidateBName={candidateB.name}
            />
          </div>
        )}
      </div>
    </div>
  );
}
