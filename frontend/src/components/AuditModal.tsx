import React from "react";
import { X } from "lucide-react";
import { useCityStore } from "../store/useCityStore";

export const AuditModal: React.FC = () => {
  const open = useCityStore((s) => s.auditOpen);
  const entries = useCityStore((s) => s.auditEntries);
  const setOpen = useCityStore((s) => s.setAuditOpen);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="max-h-[80vh] w-full max-w-xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h3 className="text-sm font-bold text-teal-700">
            Immutable Human & AI Audit Trail (SQLite)
          </h3>
          <button
            onClick={() => setOpen(false)}
            className="rounded p-1 text-slate-600 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[65vh] divide-y divide-slate-800 overflow-y-auto px-4 py-2 text-xs">
          {entries.length === 0 ? (
            <div className="py-6 text-center text-slate-600">No audit entries yet.</div>
          ) : (
            entries.map((e) => (
              <div key={e.id} className="py-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-600">
                    #{e.id} [{e.actor}] {e.action}
                  </span>
                  <span className="font-mono text-[10px] text-slate-600">{e.created_at}</span>
                </div>
                {e.rationale && <div className="mt-0.5 text-[11px] text-slate-600">{e.rationale}</div>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
