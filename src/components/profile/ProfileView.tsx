import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { LogOut, Trophy, User as UserIcon } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

export function ProfileView() {
  const { profile, signOut } = useAuth();
  const [rank, setRank] = useState<number | null>(null);
  const [isLoadingRank, setIsLoadingRank] = useState(true);

  useEffect(() => {
    if (!profile) return;

    let isMounted = true;

    async function fetchRank() {
      if (profile!.matches_played <= 0) {
        setRank(null);
        setIsLoadingRank(false);
        return;
      }

      setIsLoadingRank(true);
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id')
          .eq('is_opted_in', true)
          .gt('matches_played', 0)
          .order('elo_rating', { ascending: false });

        if (!isMounted) return;

        if (error) {
          console.error('Error fetching rank:', error.message);
          setRank(null);
        } else if (data) {
          const index = data.findIndex((p) => p.id === profile!.id);
          setRank(index !== -1 ? index + 1 : null);
        }
      } catch (err) {
        console.error('Exception fetching rank:', err);
        if (isMounted) setRank(null);
      } finally {
        if (isMounted) setIsLoadingRank(false);
      }
    }

    fetchRank();

    return () => {
      isMounted = false;
    };
  }, [profile]);

  if (!profile) return null;

  return (
    <div className="min-h-full w-full max-w-md mx-auto px-4 pt-6 pb-10 flex flex-col">
      <div className="w-full my-auto space-y-5 pb-6">
        {/* Centered Tab Header */}
        <h1 className="flex items-center justify-center gap-2 font-bold text-lg sm:text-xl tracking-tight text-slate-900">
          <UserIcon className="w-5 h-5 text-slate-900" aria-hidden="true" />
          <span>Profile</span>
        </h1>

      {/* Profile Photo (Square) */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="aspect-square w-full rounded-[28px] overflow-hidden border border-slate-200/90 shadow-xl shadow-slate-200/80 bg-white"
      >
        <img
          src={profile.photo_url}
          alt={profile.name}
          className="w-full h-full object-cover"
        />
      </motion.div>

      {/* Student Details */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-sm space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight truncate">
            {profile.name}
          </h2>
          <span className="text-xs font-mono font-semibold text-slate-500 shrink-0">
            {profile.college_id}
          </span>
        </div>
        <p className="text-xs text-slate-500 font-medium">
          {profile.department || 'General Department'}
        </p>
      </div>

      {/* Current Rank */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-500 border border-amber-200 flex items-center justify-center">
            <Trophy className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold text-slate-700">Current Rank</span>
        </div>

        <div className="text-right">
          {isLoadingRank ? (
            <span className="text-sm font-mono font-bold text-slate-400">...</span>
          ) : rank ? (
            <span className="text-xl font-black text-slate-900 font-mono">#{rank}</span>
          ) : (
            <span className="text-sm font-bold text-slate-400">Unranked</span>
          )}
        </div>
      </div>

      {/* Sign Out Button */}
      <button
        onClick={signOut}
        className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 font-bold text-xs transition flex items-center justify-center space-x-2 cursor-pointer shadow-sm"
      >
        <LogOut className="w-3.5 h-3.5" />
        <span>Sign Out</span>
      </button>
      </div>
    </div>
  );
}
