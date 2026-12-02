import {
  useEffect,
  useRef,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from "react";
import { motion } from "framer-motion";
import { Crown } from "lucide-react";

export interface VoteSliderHandle {
  triggerVote: (slot: "A" | "B") => void;
}

interface VoteSliderProps {
  orientation: "vertical" | "horizontal";
  onVote: (slot: "A" | "B") => void;
  onPreviewChange?: (target: "A" | "B" | null, intensity: number) => void;
  disabled?: boolean;
  candidateAName?: string;
  candidateBName?: string;
}

const COMMIT_THRESHOLD = 0.62;
const AUTO_COMMIT_THRESHOLD = 0.95;
const FLICK_VELOCITY_THRESHOLD = 0.42; // px per ms (420 px/s)
const FLICK_MIN_DISTANCE_PX = 16;
const THUMB_LENGTH = 56;
const TRACK_PADDING = 4;
const TAP_SLOP_PX = 6;

export const VoteSlider = forwardRef<VoteSliderHandle, VoteSliderProps>(
  function VoteSlider(
    {
      orientation,
      onVote,
      onPreviewChange,
      disabled = false,
      candidateAName = "Candidate A",
      candidateBName = "Candidate B",
    },
    ref,
  ) {
    const isVertical = orientation === "vertical";
    const trackRef = useRef<HTMLDivElement>(null);

    const [maxTravel, setMaxTravel] = useState(80);
    const [dragOffset, setDragOffset] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [committedSlot, setCommittedSlot] = useState<"A" | "B" | null>(null);
    const [announcement, setAnnouncement] = useState("");

    const dragStateRef = useRef<{
      active: boolean;
      pointerId: number | null;
      startCoord: number;
      lastCoord: number;
      lastTime: number;
      velocity: number;
      latestOffset: number;
      moved: boolean;
      committed: boolean;
    }>({
      active: false,
      pointerId: null,
      startCoord: 0,
      lastCoord: 0,
      lastTime: 0,
      velocity: 0,
      latestOffset: 0,
      moved: false,
      committed: false,
    });

    // Measure available travel distance whenever track size or orientation changes
    useEffect(() => {
      const el = trackRef.current;
      if (!el) return;

      const updateMeasure = () => {
        const rect = el.getBoundingClientRect();
        const length = isVertical ? rect.height : rect.width;
        const available = Math.max(
          36,
          (length - THUMB_LENGTH - TRACK_PADDING * 2) / 2,
        );
        setMaxTravel(available);
      };

      updateMeasure();
      const observer = new ResizeObserver(updateMeasure);
      observer.observe(el);
      return () => observer.disconnect();
    }, [isVertical]);

    // Reset slider state when a new round becomes active
    useEffect(() => {
      if (!disabled) {
        dragStateRef.current.committed = false;
        setCommittedSlot(null);
        setDragOffset(0);
        onPreviewChange?.(null, 0);
      }
    }, [disabled, onPreviewChange]);

    const commitVote = useCallback(
      (slot: "A" | "B") => {
        if (disabled || dragStateRef.current.committed) return;
        dragStateRef.current.committed = true;
        dragStateRef.current.active = false;
        setIsDragging(false);
        setCommittedSlot(slot);
        setDragOffset(slot === "A" ? -maxTravel : maxTravel);
        onPreviewChange?.(slot, 1);
        setAnnouncement(
          `Crowned ${slot === "A" ? candidateAName : candidateBName}`,
        );
        onVote(slot);
      },
      [
        disabled,
        maxTravel,
        onPreviewChange,
        onVote,
        candidateAName,
        candidateBName,
      ],
    );

    useImperativeHandle(
      ref,
      () => ({
        triggerVote: (slot: "A" | "B") => {
          commitVote(slot);
        },
      }),
      [commitVote],
    );

    const resetDrag = useCallback(() => {
      dragStateRef.current.active = false;
      dragStateRef.current.pointerId = null;
      setIsDragging(false);
      if (!dragStateRef.current.committed) {
        setDragOffset(0);
        onPreviewChange?.(null, 0);
      }
    }, [onPreviewChange]);

    const updatePreviewFromOffset = useCallback(
      (offset: number) => {
        const progress = maxTravel > 0 ? offset / maxTravel : 0;
        const absProgress = Math.abs(progress);
        if (absProgress > 0.12) {
          onPreviewChange?.(progress < 0 ? "A" : "B", absProgress);
        } else {
          onPreviewChange?.(null, 0);
        }
        return progress;
      },
      [maxTravel, onPreviewChange],
    );

    const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || !trackRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);

      const pointerCoord = isVertical ? e.clientY : e.clientX;
      const now = performance.now();

      dragStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        startCoord: pointerCoord,
        lastCoord: pointerCoord,
        lastTime: now,
        velocity: 0,
        latestOffset: 0,
        moved: false,
        committed: false,
      };

      setIsDragging(true);
    };

    const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragStateRef.current.active || dragStateRef.current.committed)
        return;
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;

      const currentCoord = isVertical ? e.clientY : e.clientX;
      const now = performance.now();
      const dt = Math.max(1, now - dragStateRef.current.lastTime);
      const instVelocity = (currentCoord - dragStateRef.current.lastCoord) / dt;

      dragStateRef.current.velocity =
        dragStateRef.current.velocity * 0.35 + instVelocity * 0.65;
      dragStateRef.current.lastCoord = currentCoord;
      dragStateRef.current.lastTime = now;

      const rawDelta = currentCoord - dragStateRef.current.startCoord;
      if (!dragStateRef.current.moved) {
        if (Math.abs(rawDelta) <= TAP_SLOP_PX) return;
        dragStateRef.current.moved = true;
      }

      const clamped = Math.max(-maxTravel, Math.min(maxTravel, rawDelta));
      dragStateRef.current.latestOffset = clamped;
      setDragOffset(clamped);

      const progress = updatePreviewFromOffset(clamped);
      if (Math.abs(progress) >= AUTO_COMMIT_THRESHOLD) {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        commitVote(progress < 0 ? "A" : "B");
      }
    };

    const handleTrackPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragStateRef.current.active || dragStateRef.current.committed) {
        resetDrag();
        return;
      }

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const { moved, latestOffset, velocity, lastTime } = dragStateRef.current;
      const progress = maxTravel > 0 ? latestOffset / maxTravel : 0;
      const isFreshFlick = performance.now() - lastTime < 90;
      const isFlick =
        isFreshFlick &&
        Math.abs(velocity) >= FLICK_VELOCITY_THRESHOLD &&
        Math.abs(latestOffset) >= FLICK_MIN_DISTANCE_PX &&
        Math.sign(velocity) === Math.sign(latestOffset);

      if (moved && (Math.abs(progress) >= COMMIT_THRESHOLD || isFlick)) {
        commitVote(latestOffset < 0 ? "A" : "B");
      } else {
        resetDrag();
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;
      const voteAKey = isVertical ? "ArrowUp" : "ArrowLeft";
      const voteBKey = isVertical ? "ArrowDown" : "ArrowRight";

      if (e.key === voteAKey || e.key === "Home") {
        e.preventDefault();
        dragStateRef.current.committed = false;
        commitVote("A");
      } else if (e.key === voteBKey || e.key === "End") {
        e.preventDefault();
        dragStateRef.current.committed = false;
        commitVote("B");
      }
    };

    const progress = maxTravel > 0 ? dragOffset / maxTravel : 0;
    const leaningSlot: "A" | "B" | null =
      committedSlot ??
      (Math.abs(progress) > 0.12 ? (progress < 0 ? "A" : "B") : null);
    const absProgress = Math.min(1, Math.abs(progress));
    const isNearCommit = absProgress >= COMMIT_THRESHOLD;

    return (
      <div
        className={`relative flex items-center justify-center select-none shrink-0 ${
          isVertical ? "h-full w-16" : "w-full max-w-lg h-16"
        }`}
      >
        {/* Visually hidden live region for screen-reader vote announcements */}
        <div className="sr-only" aria-live="polite">
          {announcement}
        </div>

        {/* Slider Track (draggable anywhere along the track) */}
        <div
          ref={trackRef}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerEnd}
          onPointerCancel={resetDrag}
          style={{
            touchAction: "none",
            WebkitUserSelect: "none",
            userSelect: "none",
          }}
          className={`relative flex items-center justify-between rounded-2xl bg-white/95 border border-slate-200/90 shadow-lg shadow-slate-200/70 backdrop-blur-md transition-colors ${
            isVertical
              ? "flex-col w-16 h-full py-1"
              : "flex-row h-16 w-full px-1"
          } ${disabled ? "opacity-75" : "cursor-pointer"}`}
        >
          {/* Dynamic Active Fill From Center */}
          {leaningSlot && (
            <div
              aria-hidden="true"
              className="absolute rounded-xl pointer-events-none transition-opacity duration-100 bg-linear-to-r from-brand-start/20 via-brand-mid/30 to-brand-end/40"
              style={
                isVertical
                  ? {
                      left: 4,
                      right: 4,
                      top:
                        leaningSlot === "A"
                          ? `${50 - absProgress * 46}%`
                          : "50%",
                      bottom:
                        leaningSlot === "B"
                          ? `${50 - absProgress * 46}%`
                          : "50%",
                    }
                  : {
                      top: 4,
                      bottom: 4,
                      left:
                        leaningSlot === "A"
                          ? `${50 - absProgress * 46}%`
                          : "50%",
                      right:
                        leaningSlot === "B"
                          ? `${50 - absProgress * 46}%`
                          : "50%",
                    }
              }
            />
          )}

          {/* End Target A (Top on mobile, Left on desktop) */}
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              if (e.detail !== 0) return;
              dragStateRef.current.committed = false;
              commitVote("A");
            }}
            aria-label={`Crown ${candidateAName}`}
            className={`relative z-10 w-12 h-12 rounded-xl flex items-center justify-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2 ${
              leaningSlot === "A" ? "bg-brand-50/90" : ""
            }`}
          />

          {/* End Target B (Bottom on mobile, Right on desktop) */}
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              if (e.detail !== 0) return;
              dragStateRef.current.committed = false;
              commitVote("B");
            }}
            aria-label={`Crown ${candidateBName}`}
            className={`relative z-10 w-12 h-12 rounded-xl flex items-center justify-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2 ${
              leaningSlot === "B" ? "bg-brand-50/90" : ""
            }`}
          />

          {/* Center Draggable Square Crown Thumb */}
          <motion.button
            type="button"
            disabled={disabled}
            onKeyDown={handleKeyDown}
            aria-label={`Vote slider. Drag or press ${
              isVertical ? "Up or Down" : "Left or Right"
            } arrow key to crown a candidate.`}
            animate={{
              x: isVertical ? 0 : dragOffset,
              y: isVertical ? dragOffset : 0,
              scale: isNearCommit ? 1.06 : isDragging ? 1.03 : 1,
            }}
            transition={
              isDragging
                ? { type: "tween", duration: 0 }
                : { type: "spring", stiffness: 520, damping: 30, mass: 0.7 }
            }
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-14 h-14 rounded-xl flex items-center justify-center shadow-lg transition-shadow focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2 ${
              isDragging
                ? "cursor-grabbing shadow-xl shadow-brand-500/35"
                : "cursor-grab shadow-brand-500/25"
            } ${
              isNearCommit || committedSlot
                ? "bg-linear-to-br from-amber-400 via-brand-mid to-brand-start text-white ring-4 ring-brand-500/25"
                : "bg-linear-to-br from-brand-start via-brand-mid to-brand-end text-white hover:shadow-xl hover:shadow-brand-500/30"
            }`}
          >
            <Crown
              className={`w-6 h-6 transition-transform ${
                isNearCommit ? "scale-110" : ""
              }`}
              strokeWidth={2.4}
            />
          </motion.button>
        </div>
      </div>
    );
  },
);
