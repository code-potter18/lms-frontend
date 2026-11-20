type AuthRoleSource = {
  role_type?: string | null;
  role?: string | null;
} | null | undefined;

const DASHBOARD_ROLES = new Set([
  "ADMIN",
  "BRANCH_ADMIN",
  "HEAD_ADMIN",
  "NURSE",
  "PHARMACIST",
  "RECEPTIONIST",
  "SUPER_ADMIN",
  "SYSTEM_ADMIN",
]);

export function getRoleType(user: AuthRoleSource): string {
  return String(user?.role_type || user?.role || "").trim().toUpperCase();
}

export function getRoleDashboardPath(user: AuthRoleSource): string | null {
  switch (getRoleType(user)) {
    case "PATIENT":
      return "/patient/dashboard";
    case "LAB_TECHNICIAN":
    case "PATHOLOGIST":
      return "/lab/dashboard";
    case "DOCTOR":
      return "/dashboard";
    default:
      return DASHBOARD_ROLES.has(getRoleType(user)) ? "/dashboard" : null;
  }
}
