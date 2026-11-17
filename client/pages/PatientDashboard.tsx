import { Navigate, useNavigate } from "react-router-dom";
import { Building2, FlaskConical, LogOut, UserRound } from "lucide-react";
import { Logo } from "@/components/hms/Logo";
import { Button } from "@/components/ui/button";
import { getUser, remove } from "@/utils/token";
import { getRoleType } from "@/utils/roleRouting";

type PatientUser = {
  username?: string | null;
  user_id?: string | null;
  patient_id?: string | null;
  role?: string | null;
  role_type?: string | null;
  branch_id?: string | null;
  branch_name?: string | null;
};

export default function PatientDashboard() {
  const navigate = useNavigate();
  const user = getUser() as PatientUser | null;

  if (getRoleType(user) !== "PATIENT") {
    return <Navigate to="/" replace />;
  }

  const handleLogout = () => {
    remove();
    localStorage.removeItem("user_info");
    localStorage.removeItem("user_photo");
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F7F9FB] font-[Manrope,sans-serif] text-slate-800">
      <header className="flex min-h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
        <Logo className="h-14 w-auto max-w-[220px]" iconPosition="left" />
        <Button
          variant="outline"
          className="gap-2"
          onClick={handleLogout}
        >
          <LogOut size={16} />
          Sign out
        </Button>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8 sm:px-8">
        <section className="rounded-2xl bg-[#00488D] p-6 text-white shadow-sm sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-100">
            Patient dashboard
          </p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
            Welcome, {user?.username || "Patient"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">
            Your account and registered branch information are available here.
            For standalone laboratory testing, visit the branch below; the lab
            staff will register your visit and selected tests.
          </p>
        </section>

        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#00488D]">
                <UserRound size={20} />
              </span>
              <div>
                <h2 className="font-bold text-slate-900">Patient account</h2>
                <p className="text-sm text-slate-500">Your registered account details</p>
              </div>
            </div>
            <dl className="mt-6 space-y-4 text-sm">
              <div className="flex justify-between gap-4 border-b border-slate-100 pb-3">
                <dt className="text-slate-500">Patient ID</dt>
                <dd className="font-semibold text-slate-900">{user?.patient_id || "Not available"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Username</dt>
                <dd className="font-semibold text-slate-900">{user?.username || "Not available"}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Building2 size={20} />
              </span>
              <div>
                <h2 className="font-bold text-slate-900">Registered branch</h2>
                <p className="text-sm text-slate-500">From your authenticated account</p>
              </div>
            </div>
            <dl className="mt-6 space-y-4 text-sm">
              <div className="flex justify-between gap-4 border-b border-slate-100 pb-3">
                <dt className="text-slate-500">Branch</dt>
                <dd className="text-right font-semibold text-slate-900">{user?.branch_name || "Not available"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Branch ID</dt>
                <dd className="font-semibold text-slate-900">{user?.branch_id || "Not available"}</dd>
              </div>
            </dl>
          </section>
        </div>

        <section className="flex gap-4 rounded-2xl border border-blue-100 bg-blue-50 p-5 sm:p-6">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#00488D]">
            <FlaskConical size={20} />
          </span>
          <div>
            <h2 className="font-bold text-slate-900">Laboratory visits and reports</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Lab staff will create your order when you visit. Technicians
              process the sample, and the pathologist verifies the report.
              Final reports continue to be delivered through the existing
              WhatsApp workflow.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
