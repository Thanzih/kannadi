import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, Eraser, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { clearActiveSession } from '../../utils/dailySession';
import { ensureAuditLogSnapshot } from '../../utils/auditLog';
import type { Profile } from '../../types';

interface ConfirmResetVotesModalProps {
  target: Profile | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function ConfirmResetVotesModal({
  target,
  isOpen,
  onClose,
  onSuccess,
}: ConfirmResetVotesModalProps) {
  const { user, profile: adminProfile, refreshProfile } = useAuth();
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setErrorMsg(null);
    }
  }, [isOpen, target?.id]);

  if (!isOpen || !target) return null;

  const handleResetVotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMsg('A moderation reason is strictly required for this reset');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const { error } = await supabase.rpc('admin_reset_user_votes', {
        p_target_id: target.id,
        p_reason: reason.trim(),
      });

      if (error) {
        throw new Error(error.message);
      }

      await ensureAuditLogSnapshot({
        actor: adminProfile,
        action: 'RESET_USER_VOTES',
        target,
      });

      if (user?.id === target.id) {
        clearActiveSession(target.id);
        await refreshProfile();
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const error = err as Error;
      console.error('Error resetting user votes:', error);
      setErrorMsg(error.message || 'Failed to reset user votes. Admin privileges required.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto overscroll-contain">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-md my-auto bg-white border border-rose-200 rounded-[28px] p-6 sm:p-7 shadow-2xl space-y-5"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-base">Reset User Votes</h3>
                <p className="text-xs text-rose-600 font-bold">Irreversible Action</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-100 text-xs text-slate-700 space-y-1">
            <p className="text-slate-500">You are about to reset all votes cast by:</p>
            <p className="font-black text-slate-900 text-sm">
              {target.name} ({target.college_id})
            </p>
            <p className="text-[11px] text-slate-500">
              This deletes their entire vote history, clears their daily session and personal favourite, recalculates all Elo ratings, and logs an entry in the audit trail.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleResetVotes} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Reset Reason <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Spam voting / Test account cleanup"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-rose-500 outline-none transition shadow-sm"
              />
            </div>

            <div className="flex items-center space-x-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50 shadow-lg shadow-rose-600/25"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Resetting...</span>
                  </>
                ) : (
                  <>
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Confirm Reset</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
