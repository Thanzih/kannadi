import type { MatchupCandidate, Profile } from '../types';

export interface PersistedActiveSession {
  date: string;
  currentRound: number;
  candidateA: MatchupCandidate;
  candidateB: MatchupCandidate;
  sessionShownIds: string[];
  dbTracked?: boolean;
}

const ACTIVE_SESSION_PREFIX = 'kannadi_active_session:';

/**
 * Returns today's calendar date in Asia/Kolkata (YYYY-MM-DD),
 * matching the PostgreSQL `current_kannadi_date()` function.
 */
export function getKannadiToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Returns true if the user has already completed their daily session today.
 */
export function hasCompletedToday(profile: Profile | null | undefined): boolean {
  if (!profile?.last_completed_date) return false;
  return profile.last_completed_date === getKannadiToday();
}

/**
 * Returns how many rounds the user has already played today (0 if none or from a prior day).
 */
export function getTodayRoundsPlayed(profile: Profile | null | undefined): number {
  if (!profile?.last_session_date) return 0;
  if (profile.last_session_date !== getKannadiToday()) return 0;
  return Math.max(0, profile.daily_rounds_played ?? 0);
}

export function loadActiveSession(userId: string): PersistedActiveSession | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${ACTIVE_SESSION_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedActiveSession;
    if (
      !parsed ||
      parsed.date !== getKannadiToday() ||
      !parsed.candidateA?.id ||
      !parsed.candidateB?.id ||
      !Array.isArray(parsed.sessionShownIds)
    ) {
      window.localStorage.removeItem(`${ACTIVE_SESSION_PREFIX}${userId}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveSession(
  userId: string,
  session: Omit<PersistedActiveSession, 'date'>
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const payload: PersistedActiveSession = {
      ...session,
      date: getKannadiToday(),
    };
    window.localStorage.setItem(`${ACTIVE_SESSION_PREFIX}${userId}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearActiveSession(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.removeItem(`${ACTIVE_SESSION_PREFIX}${userId}`);
  } catch {
    // Ignore storage errors
  }
}
