import React, { useEffect, useState, useRef } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import PatientSidebar from "./PatientSidebar";
import { remove, getUser } from "../../utils/token";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { patientPortalApi, PatientNotificationItem, PatientProfile } from "@/api/patientPortal.api";
import { PatientProfilePanel } from "../patient/PatientProfilePanel";
import {
  Menu,
  X,
  Bell,
  LogOut,
  Building2,
  FlaskConical,
  MailCheck,
  AlertCircle,
  UserCheck,
  KeyRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface PatientLayoutProps {
  children?: React.ReactNode;
}

const PatientLayout: React.FC<PatientLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<PatientNotificationItem[]>([]);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showProfilePanel, setShowProfilePanel] = useState(false);
  const [patientProfile, setPatientProfile] = useState<PatientProfile | null>(null);

  const notifDropdownRef = useRef<HTMLDivElement>(null);

  const user = getUser() as any;
  const username = user?.username || "Patient";
  const patientId = user?.patient_id || user?.user_id || "PATIENT";
  const branchName = user?.branch_name || null;

  const fetchNotifications = async () => {
    try {
      const res = await patientPortalApi.getNotifications();
      if (res.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch {
      // Quiet fail on network/backend offline
    }
  };

  const fetchProfile = async () => {
    try {
      const res = await patientPortalApi.getProfile();
      if (res.success && res.data) {
        setPatientProfile(res.data);
      }
    } catch {
      // Quiet fail on network/backend offline
    }
  };

  useEffect(() => {
    fetchNotifications();
    fetchProfile();
    const interval = setInterval(fetchNotifications, 30000); // 30s polling
    return () => clearInterval(interval);
  }, []);

  // Close notification dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        notifDropdownRef.current &&
        !notifDropdownRef.current.contains(event.target as Node)
      ) {
        setShowNotifDropdown(false);
      }
    };

    if (showNotifDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showNotifDropdown]);

  const handleLogout = () => {
    setLogoutOpen(false);
    remove();
    localStorage.removeItem("user_info");
    localStorage.removeItem("user_photo");
    navigate("/");
  };

  const handleMarkAllRead = async () => {
    try {
      await patientPortalApi.markAllNotificationsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {}
  };

  const handleToggleNotifications = () => {
    if (!showNotifDropdown) {
      fetchNotifications();
    }
    setShowNotifDropdown((prev) => !prev);
    setShowProfilePanel(false); // Close profile panel so they do not overlap
  };

  const handleToggleProfile = () => {
    setShowProfilePanel((prev) => !prev);
    setShowNotifDropdown(false); // Close notifications so they do not overlap
  };

  const getNotificationIcon = (eventType: string) => {
    const et = (eventType || "").toUpperCase();
    if (et.includes("LAB_ORDER") || et.includes("ORDER")) {
      return <FlaskConical size={15} className="text-[#00488D]" />;
    }
    if (et.includes("EMAIL_SENT") || (et.includes("EMAIL") && et.includes("SENT"))) {
      return <MailCheck size={15} className="text-emerald-600" />;
    }
    if (et.includes("EMAIL_FAILED") || et.includes("FAIL")) {
      return <AlertCircle size={15} className="text-rose-600" />;
    }
    if (et.includes("PROFILE")) {
      return <UserCheck size={15} className="text-indigo-600" />;
    }
    if (et.includes("PASSWORD") || et.includes("PWD")) {
      return <KeyRound size={15} className="text-amber-600" />;
    }
    return <Bell size={15} className="text-slate-500" />;
  };

  const handleNotificationClick = async (n: PatientNotificationItem) => {
    if (!n.is_read) {
      try {
        await patientPortalApi.markNotificationRead(n.notification_id);
        setNotifications((prev) =>
          prev.map((item) =>
            item.notification_id === n.notification_id ? { ...item, is_read: true } : item
          )
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {}
    }
    setShowNotifDropdown(false);

    const et = (n.event_type || "").toUpperCase();
    if (et.includes("LAB_ORDER") || et.includes("ORDER")) {
      navigate("/patient/lab-tests");
    } else if (et.includes("REPORT") || et.includes("EMAIL")) {
      navigate("/patient/reports");
    } else if (et.includes("PROFILE") || et.includes("PASSWORD")) {
      setShowProfilePanel(true);
    }
  };

  // Derive display initials and identifiers
  const displayInitials = patientProfile?.patient_first_name
    ? ((patientProfile.patient_first_name[0] || "P") + (patientProfile.patient_last_name?.[0] || patientProfile.patient_first_name[1] || "A")).toUpperCase()
    : (username && username !== "Patient" ? username.slice(0, 2).toUpperCase() : "PA");

  const displayName = patientProfile?.full_name || username;
  const displayPatientId = patientProfile?.patient_id || patientId;
  const displayBranch = patientProfile?.branch_name || branchName;

  return (
    <div className="flex h-screen bg-[#F7F9FB] font-[Manrope,sans-serif] overflow-hidden text-slate-800">
      <ConfirmationDialog
        open={logoutOpen}
        title="Sign Out"
        description="Are you sure you want to sign out?"
        type="warning"
        onConfirm={handleLogout}
        onCancel={() => setLogoutOpen(false)}
      />

      {/* Patient Profile Modal / Panel */}
      <PatientProfilePanel
        isOpen={showProfilePanel}
        onClose={() => setShowProfilePanel(false)}
        onProfileUpdated={(updated) => setPatientProfile(updated)}
      />

      {/* Desktop Sidebar */}
      <div className="hidden md:flex flex-shrink-0">
        <PatientSidebar unreadNotifications={unreadCount} />
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50 transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-full max-w-xs flex-1 flex-col bg-white">
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <span className="font-bold text-slate-800 text-lg">Menu</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 rounded-md text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>
            <PatientSidebar
              unreadNotifications={unreadCount}
              onItemClick={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-6 flex-shrink-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
            >
              <Menu size={22} />
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm sm:text-base">
                  {displayName}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-[#00488D]">
                  {displayPatientId}
                </span>
              </div>
              {displayBranch && (
                <div className="flex items-center gap-1 text-xs text-slate-500 hidden sm:flex">
                  <Building2 size={12} />
                  <span>{displayBranch}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Notification Bell Dropdown */}
            <div className="relative" ref={notifDropdownRef}>
              <button
                type="button"
                onClick={handleToggleNotifications}
                className="relative p-2 rounded-full text-slate-600 hover:bg-slate-100 focus:outline-none"
                aria-label="Notifications"
                aria-expanded={showNotifDropdown}
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white ring-2 ring-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white p-3 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-semibold text-slate-900 text-sm">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs text-blue-700 hover:underline font-medium"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 py-1">
                    {notifications.length === 0 ? (
                      <div className="py-8 text-center">
                        <Bell size={28} className="mx-auto text-slate-300" />
                        <p className="mt-2 text-xs text-slate-500 font-medium">
                          No notifications yet.
                        </p>
                      </div>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <div
                          key={n.notification_id}
                          onClick={() => handleNotificationClick(n)}
                          className={`p-2.5 rounded-lg text-xs transition-colors cursor-pointer flex items-start gap-2.5 ${
                            n.is_read ? "bg-white hover:bg-slate-50" : "bg-blue-50/70 hover:bg-blue-100/60"
                          }`}
                        >
                          <div className="p-1.5 rounded-md bg-white border border-slate-200/80 shadow-2xs flex-shrink-0 mt-0.5">
                            {getNotificationIcon(n.event_type)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between font-semibold text-slate-800">
                              <span className="truncate">{n.title}</span>
                              <span className="text-[10px] text-slate-400 font-normal flex-shrink-0 ml-2">
                                {new Date(n.created_at).toLocaleString([], {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                            <p className="mt-0.5 text-slate-600 line-clamp-2 leading-relaxed text-[11px]">
                              {n.message}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotifDropdown(false);
                        navigate("/patient/notifications");
                      }}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900"
                    >
                      View all notifications
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* PA Profile Avatar Button */}
            <button
              type="button"
              onClick={handleToggleProfile}
              className={`flex items-center gap-2 p-1 rounded-full transition-all focus:outline-none ${
                showProfilePanel
                  ? "ring-2 ring-[#00488D] ring-offset-2 bg-blue-50"
                  : "hover:bg-slate-100"
              }`}
              title="My Profile"
              aria-label="My Profile"
              aria-expanded={showProfilePanel}
            >
              <div className="h-8 w-8 rounded-full bg-[#00488D] text-white flex items-center justify-center font-bold text-xs shadow-sm">
                {displayInitials}
              </div>
            </button>

            {/* Sign Out */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLogoutOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-700"
            >
              <LogOut size={14} />
              Sign out
            </Button>
          </div>
        </header>

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            {children || <Outlet />}
          </div>
        </main>
      </div>
    </div>
  );
};

export default PatientLayout;
