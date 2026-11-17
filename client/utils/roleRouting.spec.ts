import { describe, expect, it } from "vitest";
import { getRoleDashboardPath, getRoleType } from "./roleRouting";

describe("role dashboard routing", () => {
  it("uses role_type and falls back to role", () => {
    expect(getRoleType({ role_type: "patient", role: "ADMIN" })).toBe("PATIENT");
    expect(getRoleType({ role: "DOCTOR" })).toBe("DOCTOR");
  });

  it.each([
    ["PATIENT", "/lab/dashboard"],
    ["ADMIN", "/dashboard"],
    ["BRANCH_ADMIN", "/dashboard"],
    ["HEAD_ADMIN", "/dashboard"],
    ["SUPER_ADMIN", "/dashboard"],
    ["SYSTEM_ADMIN", "/dashboard"],
    ["DOCTOR", "/dashboard"],
    ["LAB_TECHNICIAN", "/lab/dashboard"],
    ["PATHOLOGIST", "/lab/dashboard"],
  ])("routes %s to %s", (role, expectedPath) => {
    expect(getRoleDashboardPath({ role_type: role })).toBe(expectedPath);
  });

  it("does not default unrecognized roles to the admin dashboard", () => {
    expect(getRoleDashboardPath({ role_type: "UNRECOGNIZED" })).toBeNull();
  });
});
