import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FlaskConical,
  Activity,
  CheckCircle2,
  FileText,
  Clock,
  ArrowRight,
  Eye,
  Download,
  AlertCircle,
  Building2,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  patientPortalApi,
  PatientDashboardData,
} from "@/api/patientPortal.api";

export default function PatientDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState<PatientDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const fetchDashboard = async () => {
      try {
        setLoading(true);
        const res = await patientPortalApi.getDashboard();
        if (mounted) {
          if (res.success && res.data) {
            setData(res.data);
          } else {
            setError("Failed to load dashboard data");
          }
        }
      } catch (err: any) {
        if (mounted) {
          setError(err.response?.data?.message || err.message || "Could not connect to server");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchDashboard();
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-[#00488D]" />
          <p className="text-sm font-medium">Loading your laboratory dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">
        <div className="flex items-center gap-3">
          <AlertCircle className="h-6 w-6 text-red-600 flex-shrink-0" />
          <div>
            <h3 className="font-bold">Dashboard unavailable</h3>
            <p className="text-sm mt-1">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  const metrics = data?.metrics || {
    total_tests: 0,
    tests_in_progress: 0,
    completed_tests: 0,
    approved_reports: 0,
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#003870] to-[#005bb5] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              Laboratory Patient Portal
            </p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
              Welcome back, {data?.patient_name || "Patient"}
            </h1>
            <p className="mt-2 max-w-2xl text-xs sm:text-sm text-blue-100 leading-relaxed">
              Track your diagnostic tests in real-time, inspect sample collection milestones,
              and securely view or download your finalized, doctor-approved lab reports.
            </p>
          </div>
          <div className="flex-shrink-0">
            <Button
              onClick={() => navigate("/patient/reports")}
              className="bg-white text-[#003870] hover:bg-blue-50 font-semibold gap-2 text-sm shadow-sm"
            >
              <FileText size={16} />
              View My Reports
            </Button>
          </div>
        </div>
      </section>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {/* Total Tests */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Tests
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[#00488D]">
              <FlaskConical size={18} />
            </span>
          </div>
          <div className="mt-4">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {metrics.total_tests}
            </span>
            <p className="mt-1 text-xs text-slate-500">Registered across all visits</p>
          </div>
        </div>

        {/* Tests In Progress */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              In Progress
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Activity size={18} />
            </span>
          </div>
          <div className="mt-4">
            <span className="text-2xl sm:text-3xl font-extrabold text-amber-600">
              {metrics.tests_in_progress}
            </span>
            <p className="mt-1 text-xs text-slate-500">Currently undergoing testing</p>
          </div>
        </div>

        {/* Completed Tests */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Completed
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={18} />
            </span>
          </div>
          <div className="mt-4">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600">
              {metrics.completed_tests}
            </span>
            <p className="mt-1 text-xs text-slate-500">Results verified & finalized</p>
          </div>
        </div>

        {/* Approved Reports */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Approved Reports
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
              <FileText size={18} />
            </span>
          </div>
          <div className="mt-4">
            <span className="text-2xl sm:text-3xl font-extrabold text-purple-700">
              {metrics.approved_reports}
            </span>
            <p className="mt-1 text-xs text-slate-500">Ready for viewing & download</p>
          </div>
        </div>
      </div>

      {/* Main Grid: Recent Orders & Recent Reports */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Test Orders */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-bold text-slate-900 text-base">Recent Lab Orders</h2>
              <Link
                to="/patient/lab-tests"
                className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1"
              >
                View all <ArrowRight size={12} />
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {!data?.recent_orders || data.recent_orders.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No lab test orders found.
                </p>
              ) : (
                data.recent_orders.map((order) => (
                  <div
                    key={order.lab_order_id}
                    className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-blue-900">
                        {order.lab_order_id}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {order.created_at ? new Date(order.created_at).toLocaleDateString() : ""}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {order.tests.map((t) => (
                        <span
                          key={t.lab_order_item_id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-white border border-slate-200 text-slate-700"
                        >
                          {t.test_name}
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              t.item_status.toLowerCase().includes("complete") ||
                              t.item_status.toLowerCase().includes("approve") ||
                              t.item_status.toLowerCase().includes("report") ||
                              t.item_status.toLowerCase().includes("deliver")
                                ? "bg-emerald-500"
                                : "bg-amber-500"
                            }`}
                          />
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/patient/test-status")}
              className="w-full text-xs text-slate-700 gap-1.5"
            >
              <Activity size={14} />
              Track Progress Milestones
            </Button>
          </div>
        </section>

        {/* Recent Approved Reports */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-bold text-slate-900 text-base">Approved Lab Reports</h2>
              <Link
                to="/patient/reports"
                className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1"
              >
                View all <ArrowRight size={12} />
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {!data?.recent_reports || data.recent_reports.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  <p>No approved reports available yet.</p>
                  <p className="mt-1 text-slate-400">
                    Reports will appear here once approved and signed by the lab pathologist.
                  </p>
                </div>
              ) : (
                data.recent_reports.map((rep) => (
                  <div
                    key={rep.lab_report_id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/60 p-3 hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {rep.lab_report_id}
                        </span>
                        <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          Approved
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-1">
                        {rep.test_names.join(", ")}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Approved: {rep.approved_datetime ? new Date(rep.approved_datetime).toLocaleDateString() : "Ready"}
                      </p>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate("/patient/reports")}
                      className="text-xs gap-1 text-blue-700 hover:text-blue-900 flex-shrink-0"
                    >
                      <Eye size={13} />
                      View
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/patient/reports")}
              className="w-full text-xs text-slate-700 gap-1.5"
            >
              <FileText size={14} />
              Open Reports Archive
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
