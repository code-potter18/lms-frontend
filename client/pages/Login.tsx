import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { FlaskConical, ScanLine, ShieldCheck, FileCheck2 } from "lucide-react";
import { login } from "../api/auth.api";
import { toast } from "@/hooks/use-toast";
import ElasticPulse from "@/components/ui/Elasticpulse";
import { saveToken, saveUser } from "../utils/token";
import { Logo } from "@/components/hms/Logo";
import { usePermission } from "@/context/PermissionContext";
import { getRoleDashboardPath, getRoleType } from "@/utils/roleRouting";

export default function Login() {
  const navigate = useNavigate();
  const { refetch: refetchPermissions } = usePermission();

  const [rememberMe, setRememberMe] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!username.trim() || !password.trim()) {
      toast({
        title: "Missing Credentials",
        description: "Please enter username and password",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    try {
      // --------------------------------------------------
      // 1. LOGIN
      // --------------------------------------------------
      const response = await login(
        username.trim(),
        password,
        rememberMe
      );

      console.log("=================================");
      console.log("LOGIN RESPONSE:", response);
      console.log("LOGIN USER:", response?.user);
      console.log("ROLE TYPE:", response?.user?.role_type);
      console.log("TOKEN EXISTS:", !!response?.token);
      console.log("=================================");

      // --------------------------------------------------
      // 2. VALIDATE LOGIN RESPONSE
      // --------------------------------------------------
      if (!response?.token) {
        throw new Error(
          "Login succeeded but no authentication token was returned."
        );
      }

      if (!response?.user) {
        throw new Error(
          "Login succeeded but no user information was returned."
        );
      }

      // --------------------------------------------------
      // 3. GET ROLE TYPE
      // --------------------------------------------------
      const roleType = getRoleType(response.user);
      const dashboardPath = getRoleDashboardPath(response.user);

      if (!dashboardPath) {
        throw new Error(
          `No dashboard is configured for the ${roleType || "unknown"} role. Please contact your administrator.`
        );
      }

      console.log("Detected role_type:", roleType);

      // --------------------------------------------------
      // 4. CLEAR OLD LOGIN/PERMISSION STATE
      // --------------------------------------------------
      /*
       * This is important when an admin logs out and a doctor
       * logs in using the same browser.
       *
       * It prevents old admin permission/navigation state from
       * being reused for the doctor.
       */
      try {
        localStorage.removeItem("permissions");
        localStorage.removeItem("userPermissions");
        sessionStorage.removeItem("permissions");
        sessionStorage.removeItem("userPermissions");
      } catch (storageError) {
        console.warn(
          "Could not clear old permission state:",
          storageError
        );
      }

      // --------------------------------------------------
      // 5. SAVE NEW AUTHENTICATION INFORMATION
      // --------------------------------------------------
      saveToken(response.token, rememberMe);
      saveUser(response.user, rememberMe);
      try {
        sessionStorage.setItem("justLoggedIn", "true");
      } catch {}

      console.log("New authentication information saved.");

      // --------------------------------------------------
      // 6. LOAD PERMISSIONS FOR CURRENT USER
      // --------------------------------------------------
      try {
        await refetchPermissions();

        console.log(
          "Permissions loaded for:",
          roleType
        );
      } catch (permissionError) {
        console.warn(
          "Permission loading failed after login:",
          permissionError
        );

        /*
         * Do not stop login if permission loading fails.
         * PermissionContext can retry later.
         */
      }

      navigate(dashboardPath, {
        replace: true,
        state: { fromLogin: true },
      });
    } catch (error: any) {
      console.error("LOGIN ERROR:", error);

      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Login failed";

      toast({
        title: "Login Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-8 bg-clinical-page-bg font-manrope">
      <div className="w-full max-w-5xl flex flex-col md:flex-row rounded-xl overflow-hidden shadow-[0_25px_50px_-12px_rgba(30,58,138,0.08)] border border-[rgba(194,198,212,0.10)]">

        {/* Login Panel */}
        <div className="bg-white flex flex-col justify-center w-full md:w-[468px] flex-shrink-0 p-8 md:p-10 relative">

          <div className="mb-7">
            <div className="mb-4 -ml-2">
              <Logo className="h-20 sm:h-[88px] w-auto max-w-[360px]" iconPosition="left" />
            </div>

            <p className="text-sm font-medium leading-5 text-clinical-body">
              Please sign in to your clinical environment.
            </p>
          </div>

          <form
            onSubmit={handleLogin}
            className="flex flex-col gap-5"
          >
            {/* Username */}
            <div className="flex flex-col gap-3">
              <label className="text-[14px] font-bold tracking-[0.9px] uppercase text-clinical-label leading-[13.5px]">
                Username
              </label>

              <div className="flex items-center rounded-[4px] bg-clinical-input-bg">
                <div className="flex items-center gap-[11px] flex-1 px-4 py-3 overflow-hidden">

                  <svg
                    width="16"
                    height="14"
                    viewBox="0 0 16 14"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="flex-shrink-0"
                  >
                    <path
                      d="M0 14V0H8V3.11111H16V14H0ZM1.6 12.4444H6.4V10.8889H1.6V12.4444ZM1.6 9.33333H6.4V7.77778H1.6V9.33333ZM1.6 6.22222H6.4V4.66667H1.6V6.22222ZM1.6 3.11111H6.4V1.55556H1.6V3.11111ZM8 12.4444H14.4V4.66667H8V12.4444ZM9.6 7.77778V6.22222H12.8V7.77778H9.6ZM9.6 10.8889V9.33333H12.8V10.8889H9.6Z"
                      fill="#727783"
                    />
                  </svg>

                  <input
                    type="text"
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value)
                    }
                    placeholder="Username"
                    className="flex-1 bg-transparent text-xs font-medium outline-none border-none min-w-0 text-clinical-label placeholder:text-clinical-label/50"
                  />
                </div>
              </div>
            </div>

            {/* Password */}
            <div className="flex flex-col gap-3">
              <label className="text-[14px] font-bold tracking-[0.9px] uppercase text-clinical-label leading-[13.5px]">
                Password
              </label>

              <div className="flex items-center rounded-[4px] bg-clinical-input-bg">
                <div className="flex items-center gap-3 flex-1 px-4 py-3 overflow-hidden">

                  <svg
                    width="14"
                    height="18"
                    viewBox="0 0 14 18"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="flex-shrink-0"
                  >
                    <path
                      d="M1.66667 17.5C1.20833 17.5 0.815972 17.3368 0.489583 17.0104C0.163195 16.684 0 16.2917 0 15.8333V7.5C0 7.04167 0.163195 6.6493 0.489583 6.32292C0.815972 5.99653 1.20833 5.83333 1.66667 5.83333H2.5V4.16667C2.5 3.01389 2.90625 2.03125 3.71875 1.21875C4.53125 0.40625 5.51389 0 6.66667 0C7.81944 0 8.80208 0.40625 9.61458 1.21875C10.4271 2.03125 10.8333 3.01389 10.8333 4.16667V5.83333H11.6667C12.125 5.83333 12.5174 5.99653 12.8437 6.32292C13.1701 6.6493 13.3333 7.04167 13.3333 7.5V15.8333C13.3333 16.2917 13.1701 16.684 12.8437 17.0104C12.5174 17.3368 12.125 17.5 11.6667 17.5H1.66667ZM1.66667 15.8333H11.6667V7.5H1.66667V15.8333ZM6.66667 13.3333C7.125 13.3333 7.51736 13.1701 7.84375 12.8437C8.17014 12.5174 8.33333 12.125 8.33333 11.6667C8.33333 11.2083 8.17014 10.816 7.84375 10.4896C7.51736 10.1632 7.125 10 6.66667 10C6.20833 10 5.81597 10.1632 5.48958 10.4896 5.16319 10.816 5 11.2083 5 11.6667C5 12.125 5.16319 12.5174 5.48958 12.8437C5.81597 13.1701 6.20833 13.3333 6.66667 13.3333ZM4.16667 5.83333H9.16667V4.16667C9.16667 3.47222 8.92361 2.88194 8.4375 2.39583C7.95139 1.90972 7.36111 1.66667 6.66667 1.66667C5.97222 1.66667 5.38194 1.90972 4.89583 2.39583C4.40972 2.88194 4.16667 3.47222 4.16667 4.16667V5.83333Z"
                      fill="#727783"
                    />
                  </svg>

                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) =>
                      setPassword(e.target.value)
                    }
                    placeholder="••••••••"
                    className="flex-1 bg-transparent text-xs font-medium outline-none border-none min-w-0 text-clinical-label/50 placeholder:text-clinical-label/50"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((prev) => !prev)
                    }
                    className="flex-shrink-0 text-clinical-label/60 hover:text-clinical-label transition-colors"
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                  >
                    {showPassword ? (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m15 18-.722-3.25" />
                        <path d="M2 8a10.645 10.645 0 0 0 20 0" />
                        <path d="m20 15-1.726-2.05" />
                        <path d="m4 15 1.726-2.05" />
                        <path d="m9 18 .722-3.25" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <div
                  className="relative w-[14px] h-[14px] flex-shrink-0 rounded-[2px] border border-[#C2C6D4] bg-white cursor-pointer"
                  onClick={() =>
                    setRememberMe(!rememberMe)
                  }
                >
                  {rememberMe && (
                    <svg
                      className="absolute inset-0 w-full h-full"
                      viewBox="0 0 14 14"
                      fill="none"
                    >
                      <path
                        d="M2 7L5.5 10.5L12 3.5"
                        stroke="#00488D"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </div>

                <span className="text-xs font-medium leading-4 text-clinical-body">
                  Remember me
                </span>
              </label>

              <Link
                to="/set-password?mode=reset"
                className="text-xs font-bold leading-4 text-clinical-blue hover:underline"
              >
                Forgot Password?
              </Link>
            </div>

            {/* Login Button */}
            <div className="pt-1">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-between px-5 py-3 rounded-[4px] bg-gradient-to-br from-clinical-blue to-clinical-blue-mid shadow-[0_10px_15px_-3px_rgba(59,130,246,0.20),0_4px_6px_-4px_rgba(59,130,246,0.20)] hover:opacity-90 active:opacity-80 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <div className="flex w-full justify-center">
                    <ElasticPulse
                      size={20}
                      color="white"
                    />
                  </div>
                ) : (
                  <>
                    <span className="text-base font-bold leading-5 text-white">
                      Login
                    </span>

                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 15 15"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M7.25 14.5V12.8889H12.8889V1.61111H7.25V0H12.8889C13.3319 0 13.7112 0.157755 14.0267 0.473264C14.3422 0.788773 14.5 1.16806 14.5 1.61111V12.8889C14.5 13.3319 14.3422 13.7112 14.0267 14.0267C13.7112 14.3422 13.3319 14.5 12.8889 14.5H7.25ZM5.63889 11.2778L4.53125 10.1097L6.58542 8.05556H0V6.44444H6.58542L4.53125 4.39028L5.63889 3.22222L9.66667 7.25L5.63889 11.2778Z"
                        fill="white"
                      />
                    </svg>
                  </>
                )}
              </button>
            </div>

            {/* First-Time Patient Activation Option */}
            <div className="mt-2 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-center gap-1.5 text-xs text-center">
              <span className="font-medium text-clinical-body">
                First-time patient?
              </span>
              <Link
                to="/set-password?mode=activate"
                className="font-bold text-clinical-blue hover:underline"
              >
                Set your password &amp; activate your account
              </Link>
            </div>
          </form>
        </div>

        {/* Right Panel — Balanced Light-Dark Diagnostic Lab Design */}
        <div className="hidden md:flex flex-col flex-1 relative overflow-hidden min-h-[540px] bg-[#0F294A] rounded-r-xl">
          <div className="absolute inset-0 bg-cover bg-center bg-[url('/lab-login-bg.jpg')] scale-105" />

          {/* Balanced Light-Dark Navy & Teal Overlay so lab equipment stays visible while text remains crisp */}
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B2545]/75 via-[#0E3A66]/62 to-[#008C7E]/52" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081C38]/80 via-transparent to-[#0B2545]/35" />

          <div className="relative z-10 flex flex-col justify-between gap-6 p-9 h-full">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#2dd4bf]" />
              <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-white">
                NexaLab Diagnostics
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <h2 className="text-[28px] font-bold leading-tight tracking-[-0.6px] text-white drop-shadow-sm">
                Advanced Diagnostics.
                <br />
                Trusted Results.
              </h2>

              <p className="text-sm font-medium text-white/90 leading-relaxed max-w-md drop-shadow-sm">
                Streamlining laboratory operations from patient registration to
                verified diagnostic reports.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div className="flex items-start gap-3 p-4 rounded-xl border border-white/20 bg-[#0B2545]/45 backdrop-blur-md shadow-sm">
                <div className="p-2 rounded-lg bg-[#00baa3]/30 border border-[#2dd4bf]/35 text-white shrink-0">
                  <FlaskConical className="w-4 h-4" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <h3 className="text-sm font-bold text-white leading-snug">
                    Smart Lab Workflow
                  </h3>
                  <p className="text-xs text-white/80 leading-relaxed">
                    Guided intake to verification
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 rounded-xl border border-white/20 bg-[#0B2545]/45 backdrop-blur-md shadow-sm">
                <div className="p-2 rounded-lg bg-[#00baa3]/30 border border-[#2dd4bf]/35 text-white shrink-0">
                  <ScanLine className="w-4 h-4" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <h3 className="text-sm font-bold text-white leading-snug">
                    Sample Tracking
                  </h3>
                  <p className="text-xs text-white/80 leading-relaxed">
                    Real-time specimen traceability
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 rounded-xl border border-white/20 bg-[#0B2545]/45 backdrop-blur-md shadow-sm">
                <div className="p-2 rounded-lg bg-[#00baa3]/30 border border-[#2dd4bf]/35 text-white shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <h3 className="text-sm font-bold text-white leading-snug">
                    Accurate Results
                  </h3>
                  <p className="text-xs text-white/80 leading-relaxed">
                    Validated reference ranges
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 rounded-xl border border-white/20 bg-[#0B2545]/45 backdrop-blur-md shadow-sm">
                <div className="p-2 rounded-lg bg-[#00baa3]/30 border border-[#2dd4bf]/35 text-white shrink-0">
                  <FileCheck2 className="w-4 h-4" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <h3 className="text-sm font-bold text-white leading-snug">
                    Digital Reports
                  </h3>
                  <p className="text-xs text-white/80 leading-relaxed">
                    Instant PDF &amp; portal delivery
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}