import { getUser } from "@/utils/token";

import DoctorLayout from "@/components/layout/DoctorLayout";
import { AppLayout } from "@/components/layout/AppLayout";

import DoctorDashboard from "./doctor/Dashboard";
import Dashboard from "./Dashboard";
import { getRoleDashboardPath, getRoleType } from "@/utils/roleRouting";
import { Navigate } from "react-router-dom";

export default function DashboardRedirect() {
  const user = getUser();
  const roleType = getRoleType(user);
  const targetDashboard = getRoleDashboardPath(user);

  if (!targetDashboard) {
    return <Navigate to="/403" replace />;
  }

  if (roleType === "DOCTOR") {
    return (
      <DoctorLayout>
        <DoctorDashboard />
      </DoctorLayout>
    );
  }

  if (roleType === "LAB_TECHNICIAN") {
    return <Navigate to="/lab/dashboard" replace />;
  }

  if (roleType === "PATHOLOGIST") {
    return <Navigate to="/lab/dashboard" replace />;
  }

  if (roleType === "PATIENT") {
    return <Navigate to="/lab/dashboard" replace />;
  }

  return (
    <AppLayout>
      <Dashboard />
    </AppLayout>
  );
}