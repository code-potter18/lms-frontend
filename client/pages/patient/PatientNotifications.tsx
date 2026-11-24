import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  FlaskConical,
  MailCheck,
  AlertCircle,
  UserCheck,
  KeyRound,
  Loader2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  patientPortalApi,
  PatientNotificationItem,
} from "@/api/patientPortal.api";

export default function PatientNotifications() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<PatientNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | "unread">("all");

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const res = await patientPortalApi.getNotifications();
      if (res.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch {
      // Quiet fail
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      await patientPortalApi.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.notification_id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await patientPortalApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {}
  };

  const getEventIcon = (eventType: string) => {
    const et = (eventType || "").toUpperCase();
    if (et.includes("LAB_ORDER") || et.includes("ORDER")) {
      return <FlaskConical size={18} className="text-[#00488D]" />;
    }
    if (et.includes("EMAIL_SENT") || (et.includes("EMAIL") && et.includes("SENT"))) {
      return <MailCheck size={18} className="text-emerald-600" />;
    }
    if (et.includes("EMAIL_FAILED") || et.includes("FAIL")) {
      return <AlertCircle size={18} className="text-rose-600" />;
    }
    if (et.includes("PROFILE")) {
      return <UserCheck size={18} className="text-indigo-600" />;
    }
    if (et.includes("PASSWORD") || et.includes("PWD")) {
      return <KeyRound size={18} className="text-amber-600" />;
    }
    return <Bell size={18} className="text-slate-500" />;
  };

  const handleNavigateToEvent = (eventType: string) => {
    const et = (eventType || "").toUpperCase();
    if (et.includes("LAB_ORDER") || et.includes("ORDER")) {
      navigate("/patient/lab-tests");
    } else if (et.includes("REPORT") || et.includes("EMAIL")) {
      navigate("/patient/reports");
    } else {
      navigate("/patient/dashboard");
    }
  };

  const getActionLabel = (eventType: string) => {
    const et = (eventType || "").toUpperCase();
    if (et.includes("LAB_ORDER") || et.includes("ORDER")) {
      return "View Lab Tests \u2192";
    }
    if (et.includes("REPORT") || et.includes("EMAIL")) {
      return "View Reports \u2192";
    }
    if (et.includes("PROFILE")) {
      return "Account Overview \u2192";
    }
    if (et.includes("PASSWORD")) {
      return "Security & Account \u2192";
    }
    return "View Details \u2192";
  };

  const filtered =
    activeTab === "unread" ? notifications.filter((n) => !n.is_read) : notifications;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time updates regarding your lab orders, report emails, profile, and account security.
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleMarkAllRead}
            className="text-xs font-semibold gap-1.5 self-start text-[#00488D]"
          >
            <Check size={14} /> Mark all as read
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={`pb-3 text-sm font-semibold border-b-2 px-3 transition-colors ${
            activeTab === "all"
              ? "border-[#00488D] text-[#00488D]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          All Activity ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("unread")}
          className={`pb-3 text-sm font-semibold border-b-2 px-3 transition-colors ${
            activeTab === "unread"
              ? "border-[#00488D] text-[#00488D]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#00488D]" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Bell size={40} className="mx-auto text-slate-300" />
          <h3 className="mt-3 font-bold text-slate-700">
            {activeTab === "unread" ? "No unread notifications" : "No notifications yet"}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Updates will appear here when lab orders are created, report emails are dispatched, or account changes occur.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.notification_id}
              className={`rounded-xl border p-4 sm:p-5 transition-colors flex items-start gap-4 ${
                item.is_read
                  ? "border-slate-200 bg-white"
                  : "border-blue-200 bg-blue-50/50"
              }`}
            >
              <div className="p-2.5 rounded-lg bg-white border border-slate-100 flex-shrink-0 shadow-xs">
                {getEventIcon(item.event_type)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <h4 className="font-bold text-sm text-slate-900">{item.title}</h4>
                  <span className="text-[11px] text-slate-400">
                    {new Date(item.created_at).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  {item.message}
                </p>

                <div className="mt-3 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleNavigateToEvent(item.event_type)}
                    className="text-xs font-semibold text-[#00488D] hover:underline"
                  >
                    {getActionLabel(item.event_type)}
                  </button>

                  {!item.is_read && (
                    <button
                      type="button"
                      onClick={() => handleMarkAsRead(item.notification_id)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Mark as read
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
