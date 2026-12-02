import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Crown } from 'lucide-react';
import type { MatchupCandidate } from '../../types';

interface MatchupCardProps {
  candidate: MatchupCandidate;
  onSelect?: () => void;
  disabled?: boolean;
  slot?: 'A' | 'B';
  isLargeScreen?: boolean;
  isWinner?: boolean;
  isTargeted?: boolean;
}

export function MatchupCard({
  candidate,
  onSelect,
  disabled = false,
  slot = 'A',
  isLargeScreen = false,
  isWinner = false,
  isTargeted = false,
}: MatchupCardProps) {
  const [crownPopId, setCrownPopId] = useState<number | null>(null);
  const lastTapTimeRef = useRef<number>(0);

  useEffect(() => {
    lastTapTimeRef.current = 0;
  }, [candidate.id]);

  useEffect(() => {
    if (!isWinner) return;
    const id = Date.now();
    setCrownPopId(id);
    const timer = setTimeout(() => {
      setCrownPopId((current) => (current === id ? null : current));
    }, 720);
    return () => clearTimeout(timer);
  }, [isWinner]);
  // Ultra-smooth offset distances: horizontal on small screens, vertical on large
  const offsetDistance = 85;
  const initialX = !isLargeScreen ? (slot === 'A' ? -offsetDistance : offsetDistance) : 0;
  const exitX = !isLargeScreen ? (slot === 'A' ? -offsetDistance : offsetDistance) : 0;
  const initialY = isLargeScreen ? offsetDistance : 0;
  const exitY = isLargeScreen ? -offsetDistance : 0;

  return (
    <motion.div
      key={candidate.id}
      initial={{
        opacity: 0,
        x: initialX,
        y: initialY,
        scale: 0.95,
        filter: 'blur(3px)',
      }}
      animate={{
        opacity: 1,
        x: 0,
        y: 0,
        scale: isWinner ? [1, 1.028, 1] : isTargeted ? 1.018 : 1,
        filter: 'blur(0px)',
      }}
      exit={{
        opacity: 0,
        x: exitX,
        y: exitY,
        scale: 0.94,
        filter: 'blur(3px)',
        transition: {
          duration: 0.26,
          ease: [0.36, 0, 0.66, -0.04],
        },
      }}
      transition={{
        type: 'spring',
        damping: 28,
        stiffness: 220,
        mass: 0.75,
      }}
      whileHover={!disabled && onSelect ? { scale: 1.015 } : {}}
      whileTap={!disabled && onSelect ? { scale: 0.98 } : {}}
      onClick={() => {
        if (disabled || !onSelect) return;
        const now = performance.now();
        if (now - lastTapTimeRef.current <= 320) {
          lastTapTimeRef.current = 0;
          onSelect();
        } else {
          lastTapTimeRef.current = now;
        }
      }}
      style={{ backfaceVisibility: 'hidden' }}
      className={`absolute inset-0 w-full h-full rounded-2xl sm:rounded-[28px] overflow-hidden select-none border-2 shadow-lg transition-colors duration-200 bg-slate-900 transform-gpu will-change-transform ${
        onSelect && !disabled ? 'cursor-pointer' : ''
      } ${
        isWinner || isTargeted
          ? 'border-[#ff5864] ring-2 ring-[#ff5864]/50 shadow-rose-500/25'
          : 'border-slate-200/90 hover:border-[#ff5864]/70'
      }`}
    >
      {/* Full-Bleed 1:1 Square Image */}
      <img
        src={candidate.photo_url}
        alt={candidate.name}
        className="w-full h-full object-cover"
        loading="eager"
        decoding="async"
      />

      {/* Top subtle scrim gradient */}
      <div className="absolute inset-x-0 top-0 h-16 sm:h-24 bg-gradient-to-b from-black/55 via-black/20 to-transparent pointer-events-none" />

      {/* Live Crown Preview Badge when slider leans toward this candidate */}
      {isTargeted && !isWinner && (
        <motion.div
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-amber-400 via-[#ff5864] to-[#fd297b] text-white flex items-center justify-center shadow-lg shadow-rose-500/35 pointer-events-none"
        >
          <Crown className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.4} />
        </motion.div>
      )}

      {/* Instagram-like Center Crown Emoji Pop on Selection */}
      {crownPopId !== null && (
        <div
          key={crownPopId}
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none z-20 animate-[crown-pop_700ms_ease-out_forwards]"
        >
          <span className="text-6xl sm:text-7xl select-none drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]">
            👑
          </span>
        </div>
      )}

      {/* Bottom Scrim Gradient for Typographic Contrast */}
      <div className="absolute inset-x-0 bottom-0 h-28 sm:h-44 bg-gradient-to-t from-black/90 via-black/50 to-transparent pointer-events-none" />

      {/* Bottom Student Information */}
      <div className="absolute bottom-0 inset-x-0 p-3 sm:p-5 space-y-0.5 sm:space-y-1 pointer-events-none">
        <h3 className="text-sm sm:text-2xl font-bold text-white tracking-tight drop-shadow truncate">
          {candidate.name}
        </h3>
        {candidate.department && (
          <p className="text-[10px] sm:text-xs text-slate-200 drop-shadow truncate">
            {candidate.department}
          </p>
        )}
      </div>
    </motion.div>
  );
}
