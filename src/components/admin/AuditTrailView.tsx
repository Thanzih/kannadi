import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Shield,
  RefreshCw,
  Trash2,
  Eraser,
  RotateCcw,
  Eye,
  Pencil,
  Sliders,
  FileText,
  Search,
  User,
  ArrowRight,
  Cpu,
  type LucideIcon,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { AdminLog, AuditFieldChange, Profile } from '../../types';

interface AuditTrailViewProps {
  profiles?: Profile[];
}

interface ActionMeta {
  label: string;
  icon: LucideIcon;
  badgeClass: string;
  iconClass: string;
}

const ACTION_META: Record<string, ActionMeta> = {
  DELETE_PROFILE: {
    label: 'Profile Purged',
    icon: Trash2,
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    iconClass: 'bg-rose-50 text-rose-600 border-rose-200',
  },
  RESET_USER_VOTES: {
    label: 'Votes Reset',
    icon: Eraser,
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    iconClass: 'bg-amber-50 text-amber-600 border-amber-200',
  },
  RESET_DAILY_SESSION: {
    label: 'Session Reset',
    icon: RotateCcw,
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    iconClass: 'bg-orange-50 text-orange-600 border-orange-200',
  },
  TOGGLE_VISIBILITY: {
    label: 'Visibility Changed',
    icon: Eye,
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    iconClass: 'bg-sky-50 text-sky-600 border-sky-200',
  },
  EDIT_PROFILE: {
    label: 'Profile Edited',
    icon: Pencil,
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    iconClass: 'bg-indigo-50 text-indigo-600 border-indigo-200',
  },
  UPDATE_SETTINGS: {
    label: 'Settings Updated',
    icon: Sliders,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  },
};

const DEFAULT_ACTION_META: ActionMeta = {
  label: 'Admin Action',
  icon: FileText,
  badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  iconClass: 'bg-slate-100 text-slate-600 border-slate-200',
};

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  college_id: 'Admission No.',
  department: 'Department',
  is_opted_in: 'Visibility',
  leaderboard_top_count: 'Top Ranks',
  rounds_per_session: 'Rounds / Session',
  departments: 'Departments',
};

function formatChangeValue(key: string, val: unknown): string {
  if (key === 'is_opted_in') {
    return val ? 'Active' : 'Hidden';
  }
  if (Array.isArray(val)) {
    return `${val.length} dept${val.length === 1 ? '' : 's'}`;
  }
  if (val === null || val === undefined || val === '') {
    return 'None';
  }
  return String(val);
}

interface ResolvedActor {
  name: string;
  collegeId: string | null;
  isSystem: boolean;
}

interface ResolvedTarget {
  label: string;
  sublabel: string | null;
  isSettings: boolean;
  isDeleted: boolean;
}

function resolveActor(log: AdminLog, profilesById: Map<string, Profile>): ResolvedActor {
  const details = log.details || {};
  if (typeof details.actor_name === 'string' && details.actor_name.trim()) {
    return {
      name: details.actor_name,
      collegeId: typeof details.actor_college_id === 'string' ? details.actor_college_id : null,
      isSystem: details.actor_name === 'System' && !log.admin_id,
    };
  }

  if (log.admin_profile?.name) {
    return {
      name: log.admin_profile.name,
      collegeId: log.admin_profile.college_id || null,
      isSystem: false,
    };
  }

  if (log.admin_id) {
    const profile = profilesById.get(log.admin_id);
    if (profile) {
      return {
        name: profile.name,
        collegeId: profile.college_id,
        isSystem: false,
      };
    }
    return {
      name: 'Deleted Admin',
      collegeId: `${log.admin_id.slice(0, 8)}...`,
      isSystem: false,
    };
  }

  return {
    name: 'System',
    collegeId: null,
    isSystem: true,
  };
}

function resolveTarget(log: AdminLog, profilesById: Map<string, Profile>): ResolvedTarget {
  if (log.action === 'UPDATE_SETTINGS') {
    return {
      label: 'Platform Settings',
      sublabel: 'Global config',
      isSettings: true,
      isDeleted: false,
    };
  }

  const details = log.details || {};
  if (typeof details.target_name === 'string' && details.target_name.trim()) {
    return {
      label: details.target_name,
      sublabel: typeof details.target_college_id === 'string' ? details.target_college_id : null,
      isSettings: false,
      isDeleted: log.action === 'DELETE_PROFILE',
    };
  }

  if (log.target_user_id) {
    const profile = profilesById.get(log.target_user_id);
    if (profile) {
      return {
        label: profile.name,
        sublabel: profile.college_id,
        isSettings: false,
        isDeleted: false,
      };
    }
    return {
      label: 'Deleted User',
      sublabel: `${log.target_user_id.slice(0, 8)}...`,
      isSettings: false,
      isDeleted: true,
    };
  }

  return {
    label: 'Unknown Target',
    sublabel: null,
    isSettings: false,
    isDeleted: false,
  };
}

function getChangeSummaries(log: AdminLog): { label: string; from: string; to: string }[] {
  const details = log.details || {};
  const changes = details.changes as Record<string, AuditFieldChange> | undefined;
  if (!changes || typeof changes !== 'object') return [];

  return Object.entries(changes).map(([key, diff]) => ({
    label: FIELD_LABELS[key] || key,
    from: formatChangeValue(key, diff?.from),
    to: formatChangeValue(key, diff?.to),
  }));
}

export function AuditTrailView({ profiles = [] }: AuditTrailViewProps) {
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');

  const profilesById = useMemo(() => {
    const map = new Map<string, Profile>();
    for (const p of profiles) {
      map.set(p.id, p);
    }
    return map;
  }, [profiles]);

  const fetchLogs = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('admin_logs')
        .select('*, admin_profile:profiles!admin_logs_admin_id_fkey(name, college_id)')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        // Fallback to plain select if the foreign-key alias isn't resolvable
        const { data: fallbackData, error: fallbackError } = await supabase
          .from('admin_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);

        if (fallbackError) {
          console.error('Error fetching admin logs:', fallbackError.message);
        } else if (fallbackData) {
          setLogs(fallbackData as AdminLog[]);
        }
      } else if (data) {
        setLogs(data as AdminLog[]);
      }
    } catch (err) {
      console.error('Exception fetching admin logs:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchLogs();
  };

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== 'ALL' && log.action !== actionFilter) {
        return false;
      }
      if (!q) return true;

      const actor = resolveActor(log, profilesById);
      const target = resolveTarget(log, profilesById);
      const meta = ACTION_META[log.action] || DEFAULT_ACTION_META;
      const reason = typeof log.details?.reason === 'string' ? log.details.reason : '';

      return (
        meta.label.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        actor.name.toLowerCase().includes(q) ||
        (actor.collegeId && actor.collegeId.toLowerCase().includes(q)) ||
        target.label.toLowerCase().includes(q) ||
        (target.sublabel && target.sublabel.toLowerCase().includes(q)) ||
        reason.toLowerCase().includes(q)
      );
    });
  }, [logs, actionFilter, searchQuery, profilesById]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
            <Shield className="w-4 h-4 text-[#ff5864]" />
            <span>Administrative Audit Trail</span>
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            Record of moderation actions, profile edits, resets, and settings changes
          </p>
        </div>

        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-900 shadow-sm transition cursor-pointer"
          title="Refresh audit trail"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#ff5864]' : ''}`} />
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by admin, affected user, or reason..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:border-[#ff5864] outline-none shadow-sm transition"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter by action type"
            className="px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 outline-none shadow-sm cursor-pointer"
          >
            <option value="ALL">All Actions</option>
            {Object.entries(ACTION_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <span className="text-[11px] font-mono text-slate-400 px-2">
            {filteredLogs.length} {filteredLogs.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>
      </div>

      {/* Audit List */}
      <div className="bg-white border border-slate-200 rounded-[28px] overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400 font-medium">
            Loading audit history...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400 font-medium">
            {logs.length === 0
              ? 'No administrative actions recorded yet.'
              : 'No audit entries match your current filter.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredLogs.map((log) => {
              const meta = ACTION_META[log.action] || {
                ...DEFAULT_ACTION_META,
                label: log.action,
              };
              const Icon = meta.icon;
              const actor = resolveActor(log, profilesById);
              const target = resolveTarget(log, profilesById);
              const changeSummaries = getChangeSummaries(log);
              const details = log.details || {};
              const reason =
                typeof details.reason === 'string' && details.reason.trim()
                  ? details.reason.trim()
                  : null;

              const dateObj = new Date(log.created_at);
              const dateStr = dateObj.toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={log.id}
                  className="p-4 flex flex-col gap-2.5 text-xs hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {/* Action + Actor -> Target */}
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${meta.iconClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0">
                        <span
                          className={`font-bold text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>

                        {/* Who did it */}
                        <span className="inline-flex items-center gap-1 text-slate-700 font-semibold">
                          {actor.isSystem ? (
                            <Cpu className="w-3 h-3 text-slate-400" />
                          ) : (
                            <User className="w-3 h-3 text-slate-400" />
                          )}
                          <span>{actor.name}</span>
                          {actor.collegeId && (
                            <span className="font-mono text-[11px] text-slate-400 font-normal">
                              ({actor.collegeId})
                            </span>
                          )}
                        </span>

                        <ArrowRight className="w-3 h-3 text-slate-300 shrink-0" />

                        {/* What / Who was affected */}
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            target.isDeleted
                              ? 'text-rose-700'
                              : target.isSettings
                              ? 'text-emerald-700'
                              : 'text-slate-900'
                          }`}
                        >
                          <span>{target.label}</span>
                          {target.sublabel && (
                            <span className="font-mono text-[11px] text-slate-400 font-normal">
                              ({target.sublabel})
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Timestamp */}
                    <span
                      title={dateObj.toLocaleString()}
                      className="text-[11px] font-mono text-slate-400 shrink-0 self-end sm:self-auto"
                    >
                      {dateStr}
                    </span>
                  </div>

                  {/* Impact / Changes / Reason */}
                  {(changeSummaries.length > 0 ||
                    typeof details.is_opted_in === 'boolean' ||
                    typeof details.votes_deleted === 'number' ||
                    reason) && (
                    <div className="pl-11 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      {log.action === 'TOGGLE_VISIBILITY' &&
                        typeof details.is_opted_in === 'boolean' && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                            {details.is_opted_in
                              ? 'Hidden → Active (visible in voting)'
                              : 'Active → Hidden (excluded from voting)'}
                          </span>
                        )}

                      {typeof details.votes_deleted === 'number' && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-medium">
                          {details.votes_deleted}{' '}
                          {details.votes_deleted === 1 ? 'vote' : 'votes'} removed
                        </span>
                      )}

                      {changeSummaries.map((c) => (
                        <span
                          key={c.label}
                          className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700"
                        >
                          <span className="font-semibold">{c.label}:</span>{' '}
                          <span className="text-slate-400 line-through">{c.from}</span>{' '}
                          <span className="text-slate-400">→</span>{' '}
                          <span className="font-semibold text-slate-900">{c.to}</span>
                        </span>
                      ))}

                      {reason && (
                        <span className="text-slate-600">
                          <span className="font-semibold text-slate-500">Reason:</span>{' '}
                          <span className="italic text-slate-500">{reason}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
