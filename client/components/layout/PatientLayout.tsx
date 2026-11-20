import React, { useEffect, useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import PatientSidebar from "./PatientSidebar";
import { remove, getUser } from "../../utils/token";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { patientPortalApi, PatientNotificationItem } from "@/api/patientPortal.api";
import {
  Menu,
  X,
  Bell,
  LogOut,
  User as UserIcon,
  Building2,
  CheckCircle2,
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

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000); // 30s polling
    return () => clearInterval(interval);
  }, []);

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
                  {username}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-[#00488D]">
                  {patientId}
                </span>
              </div>
              {branchName && (
                <div className="flex items-center gap-1 text-xs text-slate-500 hidden sm:flex">
                  <Building2 size={12} />
                  <span>{branchName}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Notification Bell Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifDropdown(!showNotifDropdown)}
                className="relative p-2 rounded-full text-slate-600 hover:bg-slate-100 focus:outline-none"
                aria-label="Notifications"
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white ring-2 ring-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white p-3 shadow-xl z-50">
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
                      <p className="py-6 text-center text-xs text-slate-500">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <div
                          key={n.notification_id}
                          className={`p-2.5 rounded-lg text-xs transition-colors ${
                            n.is_read ? "bg-white" : "bg-blue-50/70"
                          }`}
                        >
                          <div className="flex items-center justify-between font-semibold text-slate-800">
                            <span>{n.title}</span>
                            <span className="text-[10px] text-slate-400 font-normal">
                              {new Date(n.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-600 leading-relaxed">
                            {n.message}
                          </p>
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

            {/* Profile Avatar / Quick Link */}
            <button
              type="button"
              onClick={() => navigate("/patient/profile")}
              className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
              title="View Profile"
            >
              <div className="h-8 w-8 rounded-full bg-[#00488D] text-white flex items-center justify-center font-bold text-xs">
                {username.slice(0, 2).toUpperCase()}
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
