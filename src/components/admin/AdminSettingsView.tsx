import { useState, useEffect, useCallback } from "react";
import {
  Sliders,
  Trophy,
  Play,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Building2,
  Plus,
  X,
  Pencil,
  Trash2,
  Check,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../context/AuthContext";
import { DEPARTMENTS } from "../../constants/departments";
import { isMissingRpcError, recordAdminAuditFallback } from "../../utils/auditLog";
import type { AuditFieldChange } from "../../types";

export function AdminSettingsView() {
  const { profile: adminProfile } = useAuth();
  const [topCount, setTopCount] = useState<number>(10);
  const [roundsPerSession, setRoundsPerSession] = useState<number>(10);
  const [departments, setDepartments] = useState<string[]>([...DEPARTMENTS]);
  const [initialSettings, setInitialSettings] = useState<{
    topCount: number;
    roundsPerSession: number;
    departments: string[];
  }>({
    topCount: 10,
    roundsPerSession: 10,
    departments: [...DEPARTMENTS],
  });
  const [newDepartment, setNewDepartment] = useState<string>("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase.from("app_settings").select("*");
      if (error) {
        console.warn(
          "app_settings table query warning (using defaults):",
          error.message,
        );
      } else if (data) {
        let loadedTop = 10;
        let loadedRounds = 10;
        let loadedDepts: string[] = [...DEPARTMENTS];

        data.forEach((row: { key: string; value: unknown }) => {
          if (
            row.key === "leaderboard_top_count" &&
            typeof row.value === "number"
          ) {
            loadedTop = row.value;
            setTopCount(row.value);
          }
          if (
            row.key === "rounds_per_session" &&
            typeof row.value === "number"
          ) {
            loadedRounds = row.value;
            setRoundsPerSession(row.value);
          }
          if (row.key === "departments" && Array.isArray(row.value)) {
            const valid = row.value.filter(
              (item): item is string =>
                typeof item === "string" && item.trim().length > 0,
            );
            if (valid.length > 0) {
              loadedDepts = valid;
              setDepartments(valid);
            }
          }
        });

        setInitialSettings({
          topCount: loadedTop,
          roundsPerSession: loadedRounds,
          departments: loadedDepts,
        });
      }
    } catch (err) {
      console.error("Error fetching settings:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleAddDepartment = () => {
    const trimmed = newDepartment.trim();
    if (!trimmed) return;
    if (departments.some((d) => d.toLowerCase() === trimmed.toLowerCase())) {
      setNewDepartment("");
      return;
    }
    setDepartments((prev) => [...prev, trimmed]);
    setNewDepartment("");
  };

  const handleRemoveDepartment = (indexToRemove: number) => {
    if (departments.length <= 1) {
      setErrorMsg("At least one department must remain configured.");
      return;
    }
    if (editingIndex === indexToRemove) {
      setEditingIndex(null);
      setEditingValue("");
    }
    setDepartments((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleStartEditDepartment = (index: number, currentName: string) => {
    setEditingIndex(index);
    setEditingValue(currentName);
  };

  const handleCancelEditDepartment = () => {
    setEditingIndex(null);
    setEditingValue("");
  };

  const handleConfirmEditDepartment = (index: number) => {
    const trimmed = editingValue.trim();
    if (!trimmed) return;
    const isDuplicate = departments.some(
      (d, idx) => idx !== index && d.toLowerCase() === trimmed.toLowerCase(),
    );
    if (isDuplicate) {
      setErrorMsg(`"${trimmed}" already exists in the departments list.`);
      return;
    }
    setErrorMsg(null);
    setDepartments((prev) =>
      prev.map((d, idx) => (idx === index ? trimmed : d)),
    );
    setEditingIndex(null);
    setEditingValue("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    const safeTopCount = Math.max(
      1,
      Math.min(500, Math.round(Number(topCount))),
    );
    const safeRounds = Math.max(
      2,
      Math.min(100, Math.round(Number(roundsPerSession))),
    );
    const safeDepartments = departments.map((d) => d.trim()).filter(Boolean);

    if (safeDepartments.length === 0) {
      setErrorMsg("Please configure at least one department.");
      setIsSaving(false);
      return;
    }

    try {
      const { error: rpcError } = await supabase.rpc("admin_update_settings", {
        p_leaderboard_top_count: safeTopCount,
        p_rounds_per_session: safeRounds,
        p_departments: safeDepartments,
      });

      if (rpcError) {
        if (!isMissingRpcError(rpcError)) {
          throw new Error(rpcError.message);
        }

        const now = new Date().toISOString();
        const { error: err1 } = await supabase.from("app_settings").upsert({
          key: "leaderboard_top_count",
          value: safeTopCount,
          updated_at: now,
        });

        const { error: err2 } = await supabase.from("app_settings").upsert({
          key: "rounds_per_session",
          value: safeRounds,
          updated_at: now,
        });

        const { error: err3 } = await supabase.from("app_settings").upsert({
          key: "departments",
          value: safeDepartments,
          updated_at: now,
        });

        if (err1 || err2 || err3) {
          throw new Error(
            (err1 || err2 || err3)?.message || "Failed to save settings",
          );
        }

        const changes: Record<string, AuditFieldChange> = {};
        if (initialSettings.topCount !== safeTopCount) {
          changes.leaderboard_top_count = {
            from: initialSettings.topCount,
            to: safeTopCount,
          };
        }
        if (initialSettings.roundsPerSession !== safeRounds) {
          changes.rounds_per_session = {
            from: initialSettings.roundsPerSession,
            to: safeRounds,
          };
        }
        if (
          JSON.stringify(initialSettings.departments) !==
          JSON.stringify(safeDepartments)
        ) {
          changes.departments = {
            from: initialSettings.departments,
            to: safeDepartments,
          };
        }

        if (Object.keys(changes).length > 0) {
          await recordAdminAuditFallback({
            actor: adminProfile,
            action: "UPDATE_SETTINGS",
            targetUserId: null,
            details: { changes },
          });
        }
      }

      setTopCount(safeTopCount);
      setRoundsPerSession(safeRounds);
      setDepartments(safeDepartments);
      setInitialSettings({
        topCount: safeTopCount,
        roundsPerSession: safeRounds,
        departments: safeDepartments,
      });
      setSuccessMsg("Settings updated successfully!");
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: unknown) {
      const error = err as Error;
      console.error("Save error:", error);
      setErrorMsg(error.message || "Could not save settings.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-16 text-center text-xs text-slate-400 font-medium flex items-center justify-center space-x-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#ff5864]" />
        <span>Loading settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="space-y-1">
        <h3 className="text-lg font-black text-slate-900 flex items-center space-x-2">
          <Sliders className="w-5 h-5 text-[#ff5864]" />
          <span>Platform Governance Settings</span>
        </h3>
        <p className="text-xs text-slate-500 font-medium">
          Configure matchmaking parameters and leaderboard visibility for all
          students.
        </p>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-xs flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-5 bg-white border border-slate-200 rounded-[28px] p-6 shadow-sm"
      >
        {/* Leaderboard Top Ranks Count */}
        <div className="space-y-2">
          <div className="flex items-center space-x-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
            <Trophy className="w-4 h-4 text-amber-500" />
            <label htmlFor="topCount">Leaderboard Display Depth</label>
          </div>
          <p className="text-xs text-slate-500">
            Number of top-ranked participants shown on the campus leaderboard.
          </p>
          <div className="flex items-center space-x-3">
            <input
              id="topCount"
              type="number"
              min={1}
              max={500}
              required
              value={topCount}
              onChange={(e) => setTopCount(Number(e.target.value))}
              className="w-32 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm font-mono font-bold focus:bg-white focus:border-[#ff5864] outline-none transition"
            />
            <div className="flex items-center space-x-1.5">
              {[10, 20, 25].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTopCount(preset)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                    topCount === preset
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100" />

        {/* Rounds Per Session */}
        <div className="space-y-2">
          <div className="flex items-center space-x-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
            <Play className="w-4 h-4 text-[#ff5864]" />
            <label htmlFor="roundsPerSession">Rounds Per Session</label>
          </div>
          <p className="text-xs text-slate-500">
            Target number of head-to-head voting rounds per session. If
            registered participants are fewer than this setting, the session
            limit automatically adapts to the member count so that every card
            shown in a session is guaranteed unique.
          </p>
          <div className="flex items-center space-x-3">
            <input
              id="roundsPerSession"
              type="number"
              min={2}
              max={100}
              required
              value={roundsPerSession}
              onChange={(e) => setRoundsPerSession(Number(e.target.value))}
              className="w-32 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm font-mono font-bold focus:bg-white focus:border-[#ff5864] outline-none transition"
            />
            <div className="flex items-center space-x-1.5">
              {[10, 20, 25].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRoundsPerSession(preset)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                    roundsPerSession === preset
                      ? "bg-[#ff5864] text-white border-[#ff5864]"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100" />

        {/* Departments */}
        <div className="space-y-3">
          <div className="flex items-center space-x-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
            <Building2 className="w-4 h-4 text-indigo-500" />
            <label htmlFor="newDepartment">Departments</label>
          </div>
          <p className="text-xs text-slate-500">
            Departments available for students during profile setup and admin
            profile editing.
          </p>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/50 divide-y divide-slate-200/70 overflow-hidden">
            {departments.map((dept, index) => (
              <div
                key={`${dept}-${index}`}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white hover:bg-slate-50/80 transition-colors"
              >
                {editingIndex === index ? (
                  <>
                    <input
                      type="text"
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleConfirmEditDepartment(index);
                        } else if (e.key === "Escape") {
                          handleCancelEditDepartment();
                        }
                      }}
                      autoFocus
                      className="flex-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-[#ff5864] text-xs font-semibold text-slate-900 outline-none"
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleConfirmEditDepartment(index)}
                        aria-label="Save department name"
                        className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition cursor-pointer"
                        title="Save"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelEditDepartment}
                        aria-label="Cancel editing"
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-semibold text-slate-800 truncate">
                      {dept}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditDepartment(index, dept)}
                        aria-label={`Edit ${dept}`}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition cursor-pointer"
                        title="Edit department"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveDepartment(index)}
                        aria-label={`Delete ${dept}`}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                        title="Delete department"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              id="newDepartment"
              type="text"
              value={newDepartment}
              onChange={(e) => setNewDepartment(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddDepartment();
                }
              }}
              placeholder="Add department (e.g. Biomedical Engg.)"
              className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-xs font-medium placeholder-slate-400 focus:bg-white focus:border-[#ff5864] outline-none transition"
            />
            <button
              type="button"
              onClick={handleAddDepartment}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3 rounded-2xl bg-linear-to-r from-[#fd297b] via-[#ff5864] to-[#ff655b] hover:opacity-95 text-white font-extrabold text-xs transition shadow-md shadow-rose-500/20 disabled:opacity-50 flex items-center justify-center space-x-2 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Settings...</span>
              </>
            ) : (
              <span>Save Configuration</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
