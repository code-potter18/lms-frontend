import React, { useState } from "react";
import {
  LayoutDashboard,
  User,
  FlaskConical,
  Activity,
  FileText,
  Bell,
  LogOut,
} from "lucide-react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { remove } from "../../utils/token";
import { Logo } from "@/components/hms/Logo";

interface PatientSidebarProps {
  unreadNotifications?: number;
  onItemClick?: () => void;
}

const PatientSidebar: React.FC<PatientSidebarProps> = ({
  unreadNotifications = 0,
  onItemClick,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const menuItems = [
    {
      name: "Dashboard",
      path: "/patient/dashboard",
      icon: LayoutDashboard,
    },
    {
      name: "My Profile",
      path: "/patient/profile",
      icon: User,
    },
    {
      name: "My Lab Tests",
      path: "/patient/lab-tests",
      icon: FlaskConical,
    },
    {
      name: "Test Status",
      path: "/patient/test-status",
      icon: Activity,
    },
    {
      name: "My Reports",
      path: "/patient/reports",
      icon: FileText,
    },
    {
      name: "Notifications",
      path: "/patient/notifications",
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : null,
    },
  ];

  const handleNavigate = (path: string) => {
    navigate(path);
    if (onItemClick) onItemClick();
  };

  const handleLogout = () => {
    setConfirmOpen(true);
  };

  return (
    <aside className="w-[240px] h-screen bg-[#f6f7f9] flex flex-col border-r border-gray-200 flex-shrink-0">
      {/* Header / Brand */}
      <div className="px-5 pt-6 pb-6 border-b border-gray-100">
        <Link to="/patient/dashboard" className="block focus:outline-none">
          <Logo className="w-full max-w-[180px] h-auto" iconPosition="left" />
        </Link>
        <div className="mt-2 text-xs font-semibold uppercase tracking-wider text-blue-700 bg-blue-50 py-0.5 px-2 rounded inline-block">
          Patient Portal
        </div>
      </div>

      <ConfirmationDialog
        open={confirmOpen}
        title="Sign Out"
        description="Are you sure you want to sign out of the Patient Portal?"
        type="warning"
        onConfirm={() => {
          remove();
          localStorage.removeItem("user_info");
          localStorage.removeItem("user_photo");
          navigate("/");
        }}
        onCancel={() => setConfirmOpen(false)}
      />

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-1.5 px-3 py-4 overflow-y-auto">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path || location.pathname.startsWith(item.path + "/");

          return (
            <button
              key={item.name}
              type="button"
              onClick={() => handleNavigate(item.path)}
              className={`
                relative
                w-full
                flex
                items-center
                justify-between
                px-3
                py-2.5
                rounded-md
                text-left
                transition-all
                duration-150
                ${
                  isActive
                    ? "bg-[#dce6f8] text-[#0f3d91] font-semibold"
                    : "text-gray-600 hover:bg-gray-200/70 hover:text-gray-900"
                }
              `}
            >
              {isActive && (
                <div className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#0f3d91]" />
              )}

              <div className="flex items-center gap-3">
                <Icon
                  className={`w-[19px] h-[19px] flex-shrink-0 ${
                    isActive ? "text-[#0f3d91]" : "text-gray-500"
                  }`}
                  strokeWidth={2}
                />
                <span className="text-[14px]">{item.name}</span>
              </div>

              {item.badge !== null && item.badge !== undefined && (
                <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Logout button at bottom */}
      <div className="p-3 border-t border-gray-200">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left text-red-600 hover:bg-red-50 transition-colors text-[14px] font-medium"
        >
          <LogOut className="w-[19px] h-[19px] flex-shrink-0" strokeWidth={2} />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};

export default PatientSidebar;
