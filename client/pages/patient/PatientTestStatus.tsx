import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  FlaskConical,
  AlertCircle,
  Loader2,
  FileText,
  Calendar,
} from "lucide-react";
import { patientPortalApi, PatientTestMilestone } from "@/api/patientPortal.api";

export default function PatientTestStatus() {
  const [milestones, setMilestones] = useState<PatientTestMilestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await patientPortalApi.getTestStatus();
        if (res.success && res.data) {
          setMilestones(res.data);
        }
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || "Failed to load test statuses");
      } finally {
        setLoading(false);
      }
    };

    fetchStatus();
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Diagnostic Status Tracking</h1>
        <p className="text-sm text-slate-500 mt-1">
          Real-time milestone progression of your lab samples through registration, laboratory processing, and pathologist sign-off.
        </p>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#00488D]" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 flex items-center gap-3">
          <AlertCircle size={20} className="text-red-600 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      ) : milestones.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Activity size={40} className="mx-auto text-slate-300" />
          <h3 className="mt-3 font-bold text-slate-700">No active test orders to track</h3>
          <p className="text-xs text-slate-400 mt-1">
            Registered tests will appear here with live step-by-step progress tracking.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {milestones.map((test) => (
            <div
              key={test.item_id}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6"
            >
              {/* Test Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base text-slate-900">{test.test_name}</span>
                    <span className="font-mono text-xs text-slate-400">({test.order_id})</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Order Item ID: <span className="font-mono">{test.item_id}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Current Phase:</span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-[#00488D]">
                    <Clock size={12} /> {test.current_stage}
                  </span>
                </div>
              </div>

              {/* Stepper Progression UI */}
              <div className="relative">
                {/* Horizontal progress bar for desktop */}
                <div className="hidden md:grid md:grid-cols-7 gap-2 relative">
                  {test.milestones.map((m, idx) => (
                    <div key={m.stage} className="flex flex-col items-center text-center relative">
                      {/* Connecting Line */}
                      {idx < test.milestones.length - 1 && (
                        <div
                          className={`absolute top-4 left-1/2 w-full h-1 -z-0 ${
                            test.stage_index > idx ? "bg-[#00488D]" : "bg-slate-200"
                          }`}
                        />
                      )}

                      {/* Circle Icon */}
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs z-10 transition-colors ${
                          m.completed
                            ? "bg-[#00488D] text-white shadow-sm"
                            : m.current
                            ? "bg-amber-500 text-white ring-4 ring-amber-100 shadow-sm"
                            : "bg-slate-200 text-slate-500"
                        }`}
                      >
                        {m.completed ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <span>{idx + 1}</span>
                        )}
                      </div>

                      {/* Stage Label */}
                      <span
                        className={`mt-2 text-xs font-semibold leading-tight max-w-[100px] ${
                          m.current
                            ? "text-amber-700 font-bold"
                            : m.completed
                            ? "text-[#00488D]"
                            : "text-slate-400"
                        }`}
                      >
                        {m.label}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Vertical timeline for mobile view */}
                <div className="md:hidden space-y-4">
                  {test.milestones.map((m, idx) => (
                    <div key={m.stage} className="flex items-start gap-3">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5 ${
                          m.completed
                            ? "bg-[#00488D] text-white"
                            : m.current
                            ? "bg-amber-500 text-white ring-2 ring-amber-100"
                            : "bg-slate-200 text-slate-500"
                        }`}
                      >
                        {m.completed ? <CheckCircle2 size={14} /> : idx + 1}
                      </div>
                      <div>
                        <span
                          className={`text-xs font-semibold block ${
                            m.current
                              ? "text-amber-700 font-bold"
                              : m.completed
                              ? "text-slate-900"
                              : "text-slate-400"
                          }`}
                        >
                          {m.label}
                        </span>
                        {m.current && (
                          <span className="text-[11px] text-amber-600 font-medium">
                            Currently in progress at this station
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
