import { useState, useEffect, useId } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  X,
  Pencil,
  Save,
  Loader2,
  AlertCircle,
  ChevronDown,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../context/AuthContext";
import { useDepartments } from "../../hooks/useDepartments";
import {
  isMissingRpcError,
  recordAdminAuditFallback,
} from "../../utils/auditLog";
import type { AuditFieldChange, Profile } from "../../types";

interface EditProfileModalProps {
  target: Profile | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditProfileModal({
  target,
  isOpen,
  onClose,
  onSuccess,
}: EditProfileModalProps) {
  const titleId = useId();
  const nameId = useId();
  const collegeIdInputId = useId();
  const deptId = useId();
  const optedInId = useId();
  const prefersReducedMotion = useReducedMotion();
  const departments = useDepartments();
  const { profile: adminProfile } = useAuth();

  const [name, setName] = useState<string>("");
  const [admissionNo, setAdmissionNo] = useState<string>("");
  const [department, setDepartment] = useState<string>("");
  const [isOptedIn, setIsOptedIn] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && target) {
      setName(target.name);
      setAdmissionNo(target.college_id);
      setDepartment(target.department || "");
      setIsOptedIn(target.is_opted_in);
      setErrorMsg(null);
    }
  }, [isOpen, target]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !target) return null;

  // Include legacy/custom department value if it isn't in the configured list
  const departmentOptions: string[] =
    department && !departments.includes(department)
      ? [department, ...departments]
      : [...departments];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      setErrorMsg("Full name is required");
      return;
    }
    const normalizedAdmissionNo = admissionNo.trim();
    if (!/^\d{4}$/.test(normalizedAdmissionNo)) {
      setErrorMsg("Admission No. must be a 4-digit number (e.g. 2245)");
      return;
    }
    if (!department.trim()) {
      setErrorMsg("Department is required");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const nextName = name.trim();
    const nextCollegeId = normalizedAdmissionNo.toUpperCase();
    const nextDept = department.trim();

    try {
      const { error: rpcError } = await supabase.rpc("admin_update_profile", {
        p_target_id: target.id,
        p_name: nextName,
        p_college_id: nextCollegeId,
        p_department: nextDept,
        p_is_opted_in: isOptedIn,
      });

      if (rpcError) {
        if (!isMissingRpcError(rpcError)) {
          if (
            rpcError.code === "23505" ||
            rpcError.message.includes("unique")
          ) {
            throw new Error(
              "This admission no. is already registered to another account.",
            );
          }
          throw new Error(rpcError.message);
        }

        const { error: updateError } = await supabase
          .from("profiles")
          .update({
            name: nextName,
            college_id: nextCollegeId,
            department: nextDept,
            is_opted_in: isOptedIn,
          })
          .eq("id", target.id);

        if (updateError) {
          if (
            updateError.code === "23505" ||
            updateError.message.includes("unique")
          ) {
            throw new Error(
              "This admission no. is already registered to another account.",
            );
          }
          throw new Error(updateError.message);
        }

        const changes: Record<string, AuditFieldChange> = {};
        if (target.name !== nextName)
          changes.name = { from: target.name, to: nextName };
        if (target.college_id !== nextCollegeId)
          changes.college_id = { from: target.college_id, to: nextCollegeId };
        if ((target.department || "") !== nextDept)
          changes.department = {
            from: target.department || null,
            to: nextDept,
          };
        if (target.is_opted_in !== isOptedIn)
          changes.is_opted_in = { from: target.is_opted_in, to: isOptedIn };

        if (Object.keys(changes).length > 0) {
          await recordAdminAuditFallback({
            actor: adminProfile,
            action: "EDIT_PROFILE",
            targetUserId: target.id,
            details: {
              target_name: nextName,
              target_college_id: nextCollegeId,
              target_department: nextDept,
              changes,
            },
          });
        }
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const error = err as Error;
      console.error("Error updating profile:", error);
      setErrorMsg(error.message || "Failed to update profile.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto overscroll-contain"
      >
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.18 }}
          className="w-full max-w-md my-auto bg-white border border-slate-200 rounded-[28px] p-6 sm:p-7 shadow-2xl space-y-5"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-2xl bg-brand-50 text-brand border border-brand-200 flex items-center justify-center">
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h3 id={titleId} className="font-bold text-slate-900 text-base">
                  Edit Student Profile
                </h3>
                <p className="text-xs text-slate-400">Update roster details</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close edit dialog"
              className="p-2 rounded-xl bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1">
              <label
                htmlFor={nameId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
              >
                Full Name <span className="text-brand">*</span>
              </label>
              <input
                id={nameId}
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-brand text-sm text-slate-900 outline-none transition font-display font-medium"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor={collegeIdInputId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
              >
                Admission No. <span className="text-brand">*</span>
              </label>
              <input
                id={collegeIdInputId}
                type="text"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                required
                value={admissionNo}
                onChange={(e) =>
                  setAdmissionNo(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="e.g. 2245"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-brand text-sm text-slate-900 font-mono outline-none transition font-medium"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor={deptId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
              >
                Department <span className="text-brand">*</span>
              </label>
              <div className="relative">
                <select
                  id={deptId}
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full appearance-none px-3.5 py-2.5 pr-10 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-brand text-sm text-slate-900 outline-none transition font-display font-medium cursor-pointer"
                >
                  <option value="" disabled>
                    Select department
                  </option>
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <label
                htmlFor={optedInId}
                className="text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Visible in matchmaking &amp; leaderboard
              </label>
              <input
                id={optedInId}
                type="checkbox"
                checked={isOptedIn}
                onChange={(e) => setIsOptedIn(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-brand cursor-pointer"
              />
            </div>

            <div className="flex items-center space-x-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-linear-to-r from-brand-start via-brand-mid to-brand-end hover:opacity-95 text-white text-xs font-bold transition shadow-lg shadow-brand/20 flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2
                    className="w-4 h-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save Changes</span>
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
