import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  clearActiveSession,
  getTodayRoundsPlayed,
  hasCompletedToday,
  loadActiveSession,
  saveActiveSession,
} from '../utils/dailySession';
import type { MatchupCandidate } from '../types';

export type MatchupPhase =
  | 'checking'
  | 'pre-match'
  | 'playing'
  | 'complete'
  | 'insufficient'
  | 'exhausted';

export function useMatchup(defaultRounds = 10) {
  const { profile, refreshProfile } = useAuth();

  const [phase, setPhase] = useState<MatchupPhase>('checking');
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [maxRounds, setMaxRounds] = useState<number>(defaultRounds);
  const [todayRoundsPlayed, setTodayRoundsPlayed] = useState<number>(0);
  const [candidateA, setCandidateA] = useState<MatchupCandidate | null>(null);
  const [candidateB, setCandidateB] = useState<MatchupCandidate | null>(null);
  const [nextCandidate, setNextCandidate] = useState<MatchupCandidate | null>(null);
  const [swappedSlot, setSwappedSlot] = useState<'A' | 'B' | null>(null);
  const [lastWinnerSlot, setLastWinnerSlot] = useState<'A' | 'B' | null>(null);
  const [sessionShownIds, setSessionShownIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isVoting, setIsVoting] = useState<boolean>(false);
  const [finalWinner, setFinalWinner] = useState<MatchupCandidate | null>(null);
  const [savedFavorite, setSavedFavorite] = useState<MatchupCandidate | null>(null);
  const [hasSavedSession, setHasSavedSession] = useState<boolean>(false);
  const [quotaMessage, setQuotaMessage] = useState<string | null>(null);

  const shownIdsRef = useRef<string[]>([]);
  shownIdsRef.current = sessionShownIds;

  const phaseRef = useRef<MatchupPhase>(phase);
  phaseRef.current = phase;

  const preloadImage = (url: string) => {
    if (!url) return;
    const img = new Image();
    img.src = url;
  };

  const fetchCandidateById = useCallback(async (candidateId: string): Promise<MatchupCandidate | null> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, college_id, photo_url, department, elo_rating')
        .eq('id', candidateId)
        .eq('is_opted_in', true)
        .maybeSingle();

      if (error) {
        console.error('Error fetching favourite candidate:', error.message);
        return null;
      }
      return (data as MatchupCandidate | null) ?? null;
    } catch (err) {
      console.error('Exception fetching favourite candidate:', err);
      return null;
    }
  }, []);

  const fetchUniqueCandidate = async (
    activeOpponentId: string,
    excludedIds: string[]
  ): Promise<MatchupCandidate | null> => {
    try {
      const { data, error } = await supabase.rpc('get_next_challenger', {
        p_king_id: activeOpponentId || '00000000-0000-0000-0000-000000000000',
        p_excluded_ids: excludedIds,
      });

      if (error) {
        console.error('Error fetching candidate:', error.message);
        return null;
      }

      if (Array.isArray(data) && data.length > 0) {
        return data[0] as MatchupCandidate;
      }

      return null;
    } catch (err) {
      console.error('Exception fetching candidate:', err);
      return null;
    }
  };

  // Check daily session status, saved favourite, and pool size on load (or after admin reset)
  const checkDailyStatus = useCallback(async () => {
    if (!profile) return;

    // Avoid flashing loading screen during active play or right after session completion
    if (phaseRef.current === 'complete' && hasCompletedToday(profile)) {
      return;
    }

    if (phaseRef.current === 'checking') {
      setIsLoading(true);
    }
    setQuotaMessage(null);

    try {
      // 0. Fetch fresh profile state from DB (avoids stale AuthContext values after tab switches)
      const { data: freshProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', profile.id)
        .maybeSingle();

      const activeProfile = (freshProfile as typeof profile | null) ?? profile;

      // 1. Fetch rounds_per_session setting
      let sessionTargetRounds = defaultRounds;
      const { data: settingsData } = await supabase
        .from('app_settings')
        .select('*')
        .eq('key', 'rounds_per_session')
        .maybeSingle();

      if (settingsData && typeof settingsData.value === 'number') {
        sessionTargetRounds = settingsData.value;
      }

      // 2. Fetch persisted personal favourite if any
      let favoriteCandidate: MatchupCandidate | null = null;
      if (activeProfile.favorite_profile_id) {
        favoriteCandidate = await fetchCandidateById(activeProfile.favorite_profile_id);
        if (favoriteCandidate) {
          preloadImage(favoriteCandidate.photo_url);
        }
      }
      setSavedFavorite(favoriteCandidate);

      // 3. Check total candidate pool size and remaining eligible challengers for this voter
      const [{ count }, { data: eligibleData, error: eligibleError }] = await Promise.all([
        supabase
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('is_opted_in', true),
        supabase.rpc('get_eligible_challenger_count'),
      ]);

      const poolSize = count || 0;
      const eligibleCount =
        !eligibleError && typeof eligibleData === 'number'
          ? eligibleData
          : Math.max(0, poolSize - 1);

      const playedToday = getTodayRoundsPlayed(activeProfile);
      const possibleSessionRounds = playedToday + Math.max(0, eligibleCount - 1);
      const effectiveMax = Math.max(1, Math.min(sessionTargetRounds, possibleSessionRounds));
      setMaxRounds(effectiveMax);

      // 4. If user already completed today's session, lock to summary state
      if (hasCompletedToday(activeProfile)) {
        clearActiveSession(profile.id);
        setHasSavedSession(false);
        setTodayRoundsPlayed(playedToday);
        setFinalWinner(favoriteCandidate);
        setPhase('complete');
        setIsLoading(false);
        return;
      }

      // 5. If pool has fewer than 2 opted-in participants
      if (poolSize < 2) {
        setPhase('insufficient');
        setIsLoading(false);
        return;
      }

      // 6. Check saved local session; only clear if DB confirms an admin reset after DB-tracked votes
      let savedSession = loadActiveSession(profile.id);
      if (
        savedSession &&
        savedSession.dbTracked &&
        freshProfile &&
        activeProfile.last_session_date === null &&
        playedToday === 0
      ) {
        clearActiveSession(profile.id);
        savedSession = null;
      }

      // 7. If no new challengers remain for this voter (all other participants already eliminated)
      if (eligibleCount < 2 && !savedSession) {
        setTodayRoundsPlayed(playedToday);
        setHasSavedSession(false);
        setFinalWinner(favoriteCandidate);
        setPhase('exhausted');
        setIsLoading(false);
        return;
      }

      // 8. If user already exhausted today's vote quota without completing (e.g. settings lowered)
      if (playedToday >= effectiveMax) {
        clearActiveSession(profile.id);
        setHasSavedSession(false);
        setTodayRoundsPlayed(playedToday);
        setFinalWinner(favoriteCandidate);
        setPhase('complete');
        setIsLoading(false);
        return;
      }

      if (savedSession && playedToday > 0 && !savedSession.dbTracked) {
        saveActiveSession(profile.id, {
          currentRound: savedSession.currentRound,
          candidateA: savedSession.candidateA,
          candidateB: savedSession.candidateB,
          sessionShownIds: savedSession.sessionShownIds,
          dbTracked: true,
        });
      }

      const effectivePlayed = Math.max(
        playedToday,
        savedSession ? Math.max(0, savedSession.currentRound - 1) : 0
      );
      setTodayRoundsPlayed(effectivePlayed);
      setHasSavedSession(Boolean(savedSession));

      // 9. Ready for pre-match screen
      setPhase((prev) => (prev === 'playing' ? prev : 'pre-match'));
    } catch (err) {
      console.error('Error checking daily session status:', err);
      setPhase('pre-match');
    } finally {
      setIsLoading(false);
    }
  }, [profile, defaultRounds, fetchCandidateById]);

  useEffect(() => {
    checkDailyStatus();
  }, [checkDailyStatus]);

  // Start or resume today's matchup session from the pre-match screen
  const startSession = useCallback(async () => {
    if (!profile) return;
    if (hasCompletedToday(profile)) {
      setPhase('complete');
      return;
    }

    setPhase('playing');
    setIsLoading(true);
    setQuotaMessage(null);
    setSwappedSlot(null);
    setLastWinnerSlot(null);
    setSessionShownIds([]);

    try {
      const playedToday = todayRoundsPlayed;
      const initialRound = Math.min(maxRounds, playedToday + 1);
      setCurrentRound(initialRound);

      // Restore exact saved pair if resuming a mid-session
      const savedSession = loadActiveSession(profile.id);
      if (savedSession) {
        const { data: activeRows } = await supabase
          .from('profiles')
          .select('id')
          .in('id', [savedSession.candidateA.id, savedSession.candidateB.id])
          .eq('is_opted_in', true);

        const activeIds = new Set((activeRows || []).map((r: { id: string }) => r.id));
        let restoredA: MatchupCandidate | null = activeIds.has(savedSession.candidateA.id)
          ? savedSession.candidateA
          : null;
        let restoredB: MatchupCandidate | null = activeIds.has(savedSession.candidateB.id)
          ? savedSession.candidateB
          : null;
        const shown = [...savedSession.sessionShownIds];

        if (!restoredA) {
          restoredA = await fetchUniqueCandidate(restoredB?.id || '00000000-0000-0000-0000-000000000000', shown);
          if (restoredA) shown.push(restoredA.id);
        }
        if (!restoredB && restoredA) {
          restoredB = await fetchUniqueCandidate(restoredA.id, shown);
          if (restoredB) shown.push(restoredB.id);
        }

        if (restoredA && restoredB) {
          const restoredRound = Math.min(maxRounds, Math.max(savedSession.currentRound, initialRound));
          setCandidateA(restoredA);
          setCandidateB(restoredB);
          setSessionShownIds(shown);
          setCurrentRound(restoredRound);
          preloadImage(restoredA.photo_url);
          preloadImage(restoredB.photo_url);
          saveActiveSession(profile.id, {
            currentRound: restoredRound,
            candidateA: restoredA,
            candidateB: restoredB,
            sessionShownIds: shown,
          });
          fetchUniqueCandidate(restoredA.id, shown).then((upcoming) => {
            if (upcoming) {
              setNextCandidate(upcoming);
              preloadImage(upcoming.photo_url);
            } else {
              setNextCandidate(null);
            }
          });
          setIsLoading(false);
          return;
        }
      }

      const zeroUuid = '00000000-0000-0000-0000-000000000000';
      const firstA =
        playedToday === 0 && savedFavorite && savedFavorite.id !== profile.id
          ? savedFavorite
          : await fetchUniqueCandidate(zeroUuid, []);
      if (!firstA) {
        setPhase(savedFavorite ? 'exhausted' : 'insufficient');
        setIsLoading(false);
        return;
      }

      const firstB = await fetchUniqueCandidate(firstA.id, [firstA.id]);
      if (!firstB) {
        setPhase(savedFavorite ? 'exhausted' : 'insufficient');
        setIsLoading(false);
        return;
      }

      setCandidateA(firstA);
      setCandidateB(firstB);
      preloadImage(firstA.photo_url);
      preloadImage(firstB.photo_url);

      const initialShown = [firstA.id, firstB.id];
      setSessionShownIds(initialShown);

      saveActiveSession(profile.id, {
        currentRound: initialRound,
        candidateA: firstA,
        candidateB: firstB,
        sessionShownIds: initialShown,
        dbTracked: playedToday > 0,
      });
      setHasSavedSession(true);

      fetchUniqueCandidate(firstA.id, initialShown).then((upcoming) => {
        if (upcoming) {
          setNextCandidate(upcoming);
          preloadImage(upcoming.photo_url);
        } else {
          setNextCandidate(null);
        }
      });
    } catch (err) {
      console.error('Error starting matchup session:', err);
      setPhase('pre-match');
    } finally {
      setIsLoading(false);
    }
  }, [profile, maxRounds, savedFavorite, todayRoundsPlayed]);

  // Persist session completion and personal favourite
  const finalizeSession = useCallback(
    async (winner: MatchupCandidate) => {
      if (profile) {
        clearActiveSession(profile.id);
      }
      setFinalWinner(winner);
      setSavedFavorite(winner);
      setPhase('complete');
      setIsVoting(false);

      const { error } = await supabase.rpc('complete_daily_session', {
        p_favorite_id: winner.id,
      });

      if (error) {
        console.error('complete_daily_session error:', error.message);
      } else {
        await refreshProfile();
      }
    },
    [profile, refreshProfile]
  );

  // Vote Handler: 'A' or 'B'
  const handleVote = async (chosenSlot: 'A' | 'B') => {
    if (!candidateA || !candidateB || isVoting || phase !== 'playing') return;

    setIsVoting(true);

    const winner = chosenSlot === 'A' ? candidateA : candidateB;
    const loser = chosenSlot === 'A' ? candidateB : candidateA;

    // Submit vote to server (enforces daily quota)
    const { error: voteError } = await supabase.rpc('submit_matchup_vote', {
      p_winner_id: winner.id,
      p_loser_id: loser.id,
    });

    if (voteError) {
      console.error('submit_matchup_vote error:', voteError.message);
      if (
        voteError.message.includes('Daily session') ||
        voteError.message.includes('quota')
      ) {
        setQuotaMessage("You've reached today's session limit.");
        await refreshProfile();
        setFinalWinner(savedFavorite || winner);
        setPhase('complete');
        setIsVoting(false);
        return;
      }
    }

    setTodayRoundsPlayed((prev) => prev + 1);
    setSavedFavorite(winner);

    // Check if session rounds reached max
    if (currentRound >= maxRounds) {
      await finalizeSession(winner);
      return;
    }

    setLastWinnerSlot(chosenSlot);

    const slotToSwap = chosenSlot === 'A' ? 'B' : 'A';
    setSwappedSlot(slotToSwap);

    let incoming = nextCandidate;
    const allShownSoFar = shownIdsRef.current;

    if (!incoming || allShownSoFar.includes(incoming.id)) {
      incoming = await fetchUniqueCandidate(winner.id, allShownSoFar);
    }

    if (!incoming) {
      await finalizeSession(winner);
      return;
    }

    preloadImage(incoming.photo_url);

    const updatedShown = [...allShownSoFar, incoming.id];
    setSessionShownIds(updatedShown);

    if (slotToSwap === 'B') {
      setCandidateB(incoming);
    } else {
      setCandidateA(incoming);
    }

    const nextRound = currentRound + 1;
    setCurrentRound(nextRound);

    if (profile) {
      saveActiveSession(profile.id, {
        currentRound: nextRound,
        candidateA: slotToSwap === 'A' ? incoming : candidateA,
        candidateB: slotToSwap === 'B' ? incoming : candidateB,
        sessionShownIds: updatedShown,
      });
      setHasSavedSession(true);
    }

    setTimeout(() => {
      setIsVoting(false);
      setLastWinnerSlot(null);
    }, 380);

    fetchUniqueCandidate(winner.id, updatedShown).then((future) => {
      if (future) {
        setNextCandidate(future);
        preloadImage(future.photo_url);
      } else {
        setNextCandidate(null);
      }
    });
  };

  return {
    phase,
    currentRound,
    maxRounds,
    todayRoundsPlayed,
    candidateA,
    candidateB,
    swappedSlot,
    lastWinnerSlot,
    finalWinner,
    savedFavorite,
    hasSavedSession,
    quotaMessage,
    isLoading,
    isVoting,
    isComplete: phase === 'complete',
    insufficientParticipants: phase === 'insufficient',
    isExhausted: phase === 'exhausted',
    startSession,
    handleVote,
    refreshDailyStatus: checkDailyStatus,
  };
}
