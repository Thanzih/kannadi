export interface Profile {
  id: string; // references auth.users UUID
  name: string;
  college_id: string; // Admission No.
  photo_url: string;
  department?: string | null;
  elo_rating: number; // Campus score
  matches_played: number;
  wins: number;
  is_opted_in: boolean;
  is_admin: boolean;
  last_session_date?: string | null;
  daily_rounds_played?: number;
  last_completed_date?: string | null;
  favorite_profile_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Vote {
  id: number;
  voter_id: string | null;
  winner_id: string;
  loser_id: string;
  created_at: string;
}

export type AdminActionType =
  | 'DELETE_PROFILE'
  | 'RESET_USER_VOTES'
  | 'RESET_DAILY_SESSION'
  | 'TOGGLE_VISIBILITY'
  | 'EDIT_PROFILE'
  | 'UPDATE_SETTINGS';

export interface AuditFieldChange {
  from: unknown;
  to: unknown;
}

export interface AdminLogDetails {
  actor_name?: string;
  actor_college_id?: string | null;
  target_name?: string;
  target_college_id?: string | null;
  target_department?: string | null;
  reason?: string;
  votes_deleted?: number;
  previous_opted_in?: boolean;
  is_opted_in?: boolean;
  changes?: Record<string, AuditFieldChange>;
  [key: string]: unknown;
}

export interface AdminLog {
  id: number;
  admin_id: string | null;
  action: AdminActionType | string;
  target_user_id: string | null;
  details: AdminLogDetails;
  created_at: string;
  admin_profile?: {
    name: string;
    college_id: string;
  } | null;
}

export interface MatchupCandidate {
  id: string;
  name: string;
  college_id: string; // Admission No.
  photo_url: string;
  department?: string | null;
  elo_rating: number;
}

export interface MatchupSessionState {
  currentRound: number;
  maxRounds: number;
  candidateA: MatchupCandidate | null;
  candidateB: MatchupCandidate | null;
  swappedSlot: 'A' | 'B' | null;
  isVoting: boolean;
  sessionShownIds: string[];
  isComplete: boolean;
}

export interface UserRankSummary {
  rank: number;
  totalParticipants: number;
  percentile: number;
  score: number;
  wins: number;
  matches: number;
  winRate: number;
}

export interface AppSettings {
  leaderboard_top_count: number;
  rounds_per_session: number;
}
