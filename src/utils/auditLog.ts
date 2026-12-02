import { supabase } from '../lib/supabase';
import type { AdminActionType, AdminLogDetails, Profile } from '../types';

/**
 * Returns true when a Supabase RPC call fails because the function has not
 * been deployed yet (PostgREST PGRST202 or Postgres undefined_function).
 */
export function isMissingRpcError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === 'PGRST202' || error.code === '42883') return true;
  const msg = (error.message || '').toLowerCase();
  return msg.includes('could not find the function') || msg.includes('does not exist');
}

interface RecordAuditFallbackParams {
  actor: Profile | null | undefined;
  action: AdminActionType;
  targetUserId?: string | null;
  details: AdminLogDetails;
}

/**
 * Fallback helper to record an audit log entry directly via RLS when a
 * corresponding server-side RPC is not yet available.
 */
export async function recordAdminAuditFallback({
  actor,
  action,
  targetUserId = null,
  details,
}: RecordAuditFallbackParams): Promise<void> {
  const enrichedDetails: AdminLogDetails = {
    ...(actor
      ? {
          actor_name: actor.name,
          actor_college_id: actor.college_id,
        }
      : {}),
    ...details,
  };

  const { error } = await supabase.from('admin_logs').insert({
    admin_id: actor?.id ?? null,
    action,
    target_user_id: targetUserId,
    details: enrichedDetails,
  });

  if (error) {
    console.warn(`Audit log fallback failed for ${action}:`, error.message);
  }
}

interface EnsureAuditSnapshotParams {
  actor: Profile | null | undefined;
  action: AdminActionType;
  target: Profile;
}

/**
 * Ensures the most recent audit log for an RPC action has actor and target
 * name/ID snapshots in `details`, even if the remote DB is still running an
 * older version of the RPC.
 */
export async function ensureAuditLogSnapshot({
  actor,
  action,
  target,
}: EnsureAuditSnapshotParams): Promise<void> {
  try {
    const { data, error } = await supabase
      .from('admin_logs')
      .select('id, details')
      .eq('action', action)
      .eq('target_user_id', target.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return;

    const existing = (data.details || {}) as AdminLogDetails;
    if (existing.target_name && existing.actor_name) return;

    const patched: AdminLogDetails = {
      ...existing,
      ...(existing.actor_name
        ? {}
        : actor
          ? { actor_name: actor.name, actor_college_id: actor.college_id }
          : {}),
      ...(existing.target_name
        ? {}
        : {
            target_name: target.name,
            target_college_id: target.college_id,
            target_department: target.department ?? null,
          }),
    };

    await supabase.from('admin_logs').update({ details: patched }).eq('id', data.id);
  } catch (err) {
    console.warn(`Failed to enrich audit snapshot for ${action}:`, err);
  }
}
