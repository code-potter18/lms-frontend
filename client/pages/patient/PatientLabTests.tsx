import React, { useEffect, useState } from "react";
import {
  FlaskConical,
  Search,
  Filter,
  Barcode,
  Calendar,
  Building2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { patientPortalApi, PatientLabTestItem } from "@/api/patientPortal.api";

export default function PatientLabTests() {
  const [items, setItems] = useState<PatientLabTestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    fetchTests();
  }, [statusFilter]);

  const fetchTests = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await patientPortalApi.getLabTests({
        search: searchTerm,
        status: statusFilter,
      });
      if (res.success && res.data) {
        setItems(res.data);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Failed to load lab tests");
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTests();
  };

  // Group items by lab_order_id
  const groupedOrders: { [orderId: string]: PatientLabTestItem[] } = {};
  for (const item of items) {
    if (!groupedOrders[item.lab_order_id]) {
      groupedOrders[item.lab_order_id] = [];
    }
    groupedOrders[item.lab_order_id].push(item);
  }

  const orderIds = Object.keys(groupedOrders);

  const getStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    if (s.includes("available")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
          <CheckCircle2 size={12} /> Report Approved & Available
        </span>
      );
    }
    if (s.includes("pending approval")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">
          <Clock size={12} /> Report Pending Approval
        </span>
      );
    }
    if (s.includes("qc approved") || s.includes("pending transfer")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-100 text-cyan-800">
          <CheckCircle2 size={12} /> QC Approved / Pending Transfer
        </span>
      );
    }
    if (s.includes("qc review pending") || s.includes("testing completed")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-[#00488D]">
          <Clock size={12} /> Testing Completed / QC Review Pending
        </span>
      );
    }
    if (s.includes("in-progress") || s.includes("testing") || s.includes("running")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-[#00488D]">
          <Clock size={12} /> Testing In Progress
        </span>
      );
    }
    if (s.includes("verif")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-[#00488D]">
          <CheckCircle2 size={12} /> Sample Verified
        </span>
      );
    }
    if (s.includes("collect")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-[#00488D]">
          <Clock size={12} /> Sample Collected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
        <Clock size={12} /> Sample Collection Pending
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Lab Tests</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review all diagnostic investigations registered under your lab orders.
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by test name, order ID, barcode..."
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#00488D]"
          />
        </form>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter size={16} className="text-slate-400 hidden sm:block" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:border-[#00488D]"
          >
            <option value="all">All Statuses</option>
            <option value="in-progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#00488D]" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 flex items-center gap-3">
          <AlertCircle size={20} className="text-red-600 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      ) : orderIds.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FlaskConical size={40} className="mx-auto text-slate-300" />
          <h3 className="mt-3 font-bold text-slate-700">No lab tests found</h3>
          <p className="text-xs text-slate-400 mt-1">
            {searchTerm ? "No tests match your search criteria." : "You currently have no registered laboratory investigations."}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {orderIds.map((orderId) => {
            const orderTests = groupedOrders[orderId];
            const firstTest = orderTests[0];

            return (
              <div
                key={orderId}
                className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
              >
                {/* Order Header Card */}
                <div className="bg-slate-50/80 px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold text-[#00488D]">
                      Order #{orderId}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                      {orderTests.length} {orderTests.length === 1 ? "Test" : "Tests Combined"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <div className="flex items-center gap-1">
                      <Calendar size={13} />
                      <span>{firstTest.order_date ? new Date(firstTest.order_date).toLocaleDateString() : "N/A"}</span>
                    </div>
                    {firstTest.branch_name && (
                      <div className="flex items-center gap-1">
                        <Building2 size={13} />
                        <span>{firstTest.branch_name}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Tests Table for this Order */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider bg-white">
                        <th className="py-3 px-6">Test Investigation</th>
                        <th className="py-3 px-6">Category</th>
                        <th className="py-3 px-6">Sample Type / Barcode</th>
                        <th className="py-3 px-6">Collection Status</th>
                        <th className="py-3 px-6">Current Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {orderTests.map((test) => (
                        <tr key={test.lab_order_item_id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 px-6 font-semibold text-slate-900">
                            {test.test_name}
                          </td>
                          <td className="py-4 px-6 text-slate-600 text-xs">
                            {test.test_category}
                          </td>
                          <td className="py-4 px-6 text-xs text-slate-600">
                            <div className="font-medium">{test.sample_type || "Blood"}</div>
                            {test.barcode && (
                              <div className="flex items-center gap-1 text-[11px] text-slate-400 font-mono mt-0.5">
                                <Barcode size={12} /> {test.barcode}
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-6 text-xs text-slate-600">
                            {test.sample_status || "Pending"}
                          </td>
                          <td className="py-4 px-6">
                            {getStatusBadge(test.status)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
