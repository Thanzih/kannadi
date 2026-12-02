import { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Trophy, X } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../context/AuthContext";
import type { Profile } from "../../types";

interface SelectedPhoto {
  profile: Profile;
  rank: number;
}

export function LeaderboardView() {
  const { profile: currentProfile } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [topCountLimit, setTopCountLimit] = useState<number>(10);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedDept, setSelectedDept] = useState<string>("All");
  const [selectedPhoto, setSelectedPhoto] = useState<SelectedPhoto | null>(
    null,
  );

  const fetchLeaderboard = useCallback(async () => {
    try {
      const { data: settingsData } = await supabase
        .from("app_settings")
        .select("*")
        .eq("key", "leaderboard_top_count")
        .maybeSingle();

      if (settingsData && typeof settingsData.value === "number") {
        setTopCountLimit(settingsData.value);
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("is_opted_in", true)
        .gt("matches_played", 0)
        .order("elo_rating", { ascending: false });

      if (error) {
        console.error("Error fetching leaderboard:", error.message);
      } else if (data) {
        setProfiles(data as Profile[]);
      }
    } catch (err) {
      console.error("Exception fetching leaderboard:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  useEffect(() => {
    if (!selectedPhoto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedPhoto(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPhoto]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    profiles.forEach((p) => {
      if (p.department) set.add(p.department.trim());
    });
    return ["All", ...Array.from(set)];
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    if (selectedDept === "All") return profiles;
    return profiles.filter((p) => p.department === selectedDept);
  }, [profiles, selectedDept]);

  const topProfiles = useMemo(
    () => filteredProfiles.slice(0, topCountLimit),
    [filteredProfiles, topCountLimit],
  );

  const trailingUserRow = useMemo(() => {
    if (!currentProfile) return null;
    const index = filteredProfiles.findIndex((p) => p.id === currentProfile.id);
    if (index === -1 || index < topCountLimit) return null;
    return { profile: filteredProfiles[index], rank: index + 1 };
  }, [filteredProfiles, currentProfile, topCountLimit]);

  const renderRow = (p: Profile, rank: number) => {
    const isCurrentUser = currentProfile?.id === p.id;

    const rowStyle =
      rank === 1
        ? "bg-gradient-to-r from-amber-100/90 via-amber-50/80 to-yellow-50/90 border-amber-300 shadow-md shadow-amber-500/10"
        : rank === 2
          ? "bg-white border-amber-200/80 shadow-sm"
          : rank === 3
            ? "bg-white border-orange-200/80 shadow-sm"
            : "bg-white border-slate-200/90 shadow-sm";

    const rankBadgeStyle =
      rank === 1
        ? "bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/30"
        : rank === 2
          ? "bg-amber-100 text-amber-900"
          : rank === 3
            ? "bg-orange-100 text-orange-900"
            : "bg-slate-100 text-slate-600";

    const rankEmoji =
      rank === 1 ? "👑" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : null;

    return (
      <button
        key={p.id}
        type="button"
        onClick={() => setSelectedPhoto({ profile: p, rank })}
        className={`w-full text-left flex items-center gap-3 p-3 rounded-2xl border transition cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#ff5864] ${rowStyle} ${
          isCurrentUser ? "ring-2 ring-[#ff5864]/40" : ""
        }`}
      >
        {/* Rank Badge */}
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center font-mono font-black text-xs shrink-0 ${rankBadgeStyle}`}
        >
          {rank}
        </div>

        {/* Thumbnail */}
        <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-slate-200/80 bg-slate-100">
          <img
            src={p.photo_url}
            alt={p.name}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        </div>

        {/* Student Details */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="font-display text-sm font-bold text-slate-900 truncate">
              {p.name}
            </p>
            {isCurrentUser && (
              <span className="px-1.5 py-0.5 rounded-md bg-rose-50 text-[#ff5864] border border-rose-200 text-[10px] font-bold shrink-0">
                You
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            {p.department || "General Department"}
          </p>
        </div>

        {rankEmoji && (
          <span
            className="text-xl leading-none shrink-0 pr-1 select-none"
            aria-hidden="true"
          >
            {rankEmoji}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex-1 w-full max-w-md mx-auto px-4 py-5 pb-28 space-y-4">
      {/* Centered Tab Header */}
      <h1 className="flex items-center justify-center gap-2 font-bold text-lg sm:text-xl tracking-tight text-slate-900">
        <Trophy className="w-5 h-5 text-amber-500" aria-hidden="true" />
        <span>Leaderboard</span>
      </h1>

      {/* Department Filter Chips */}
      {departments.length > 1 && (
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
          {departments.map((dept) => (
            <button
              key={dept}
              onClick={() => setSelectedDept(dept)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                selectedDept === dept
                  ? "bg-linear-to-r from-[#fd297b] to-[#ff5864] text-white font-extrabold shadow-md shadow-rose-500/20"
                  : "bg-white text-slate-600 hover:text-slate-900 border border-slate-200 shadow-sm"
              }`}
            >
              {dept}
            </button>
          ))}
        </div>
      )}

      {/* Loading / Empty / List */}
      {isLoading ? (
        <div className="py-20 text-center text-xs text-slate-400 font-medium">
          Loading leaderboard...
        </div>
      ) : filteredProfiles.length === 0 ? (
        <div className="text-center py-14 px-6 rounded-[28px] bg-white border border-slate-200/90 shadow-lg shadow-slate-200/50 space-y-2.5">
          <div className="w-11 h-11 mx-auto rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-500">
            <Trophy className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-900">
            {selectedDept === "All"
              ? "No Rankings Yet"
              : `No Rankings in ${selectedDept}`}
          </p>
          <p className="text-xs text-slate-500 max-w-[28ch] mx-auto text-balance leading-relaxed">
            {selectedDept === "All"
              ? "Head to the Voting Booth to cast votes and kick off the leaderboard."
              : "No students from this department have been voted on yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {topProfiles.map((p, idx) => renderRow(p, idx + 1))}

          {trailingUserRow && (
            <>
              <div className="flex items-center justify-center py-1">
                <span className="text-xs font-mono text-slate-400 tracking-widest">
                  &bull;&bull;&bull;
                </span>
              </div>
              {renderRow(trailingUserRow.profile, trailingUserRow.rank)}
            </>
          )}
        </div>
      )}

      {/* Fullscreen Photo Popup */}
      <AnimatePresence>
        {selectedPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedPhoto(null)}
            className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex flex-col"
          >
            {/* Top Bar: Student Details + Close */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 w-full px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0 text-left text-white">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono font-black text-xs shrink-0 ${
                    selectedPhoto.rank === 1
                      ? "bg-linear-to-br from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/30"
                      : selectedPhoto.rank === 2
                        ? "bg-linear-to-br from-slate-300 to-slate-400 text-slate-900 shadow-sm"
                        : selectedPhoto.rank === 3
                          ? "bg-linear-to-br from-amber-600 to-amber-700 text-white shadow-sm"
                          : "bg-white/15 text-white"
                  }`}
                >
                  {selectedPhoto.rank}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-base font-black truncate">
                      {selectedPhoto.profile.name}
                    </p>
                    {(selectedPhoto.rank === 1 ||
                      selectedPhoto.rank === 2 ||
                      selectedPhoto.rank === 3) && (
                      <span
                        className="text-base leading-none shrink-0"
                        aria-hidden="true"
                      >
                        {selectedPhoto.rank === 1
                          ? "👑"
                          : selectedPhoto.rank === 2
                            ? "🥈"
                            : "🥉"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 truncate">
                    {selectedPhoto.profile.department || "General Department"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPhoto(null)}
                className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
                aria-label="Close photo"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Centered Fullscreen Image */}
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="flex-1 min-h-0 w-full max-w-lg mx-auto p-4 pb-6 flex items-center justify-center"
            >
              <img
                src={selectedPhoto.profile.photo_url}
                alt={selectedPhoto.profile.name}
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
