import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ShieldCheck,
  Lock,
  User,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Eye,
  EyeOff,
  RotateCw,
} from "lucide-react";
import { Logo } from "@/components/hms/Logo";
import { Button } from "@/components/ui/button";
import { patientPortalApi } from "@/api/patientPortal.api";

export default function SetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isResetMode = searchParams.get("mode") === "reset";

  // Step 1: Identifier Entry -> Step 2: Token Verification -> Step 3: Password Setup
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [identifier, setIdentifier] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isAlreadyActive, setIsAlreadyActive] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Pre-fill identifier from query params if available (never auto-fill token)
  useEffect(() => {
    const idParam = searchParams.get("id") || searchParams.get("identifier");
    if (idParam) {
      setIdentifier(idParam);
    }
  }, [searchParams]);

  // Resend countdown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Password rules validation
  const rules = {
    length: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[!@#$%^&*(),.?":{}|<>]/.test(newPassword),
  };
  const isPasswordValid = Object.values(rules).every(Boolean);

  // Step 1: Request Verification Code to Email
  const handleRequestToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError("Please enter your Patient ID or registered email.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await patientPortalApi.requestPasswordSetup(
        identifier.trim(),
        isResetMode ? "reset" : "activate"
      );
      if (res.isAlreadyActive) {
        setIsAlreadyActive(true);
        setSuccessMessage(res.message);
        return;
      }
      if (res.success) {
        setSuccessMessage(res.message || "A verification code has been sent to your registered email address.");
        setToken(""); // Verification code field must start completely empty
        setResendCooldown(60);
        setStep(2);
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || "Could not find patient record";
      if (msg.includes("already been activated") || msg.includes("already active")) {
        setIsAlreadyActive(true);
        setSuccessMessage(msg);
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify Token through Backend before displaying Password Setup
  const handleVerifyToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanToken = token.trim();
    if (!cleanToken) {
      setError("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await patientPortalApi.verifyToken({
        identifier: identifier.trim(),
        token: cleanToken,
      });

      if (res.success) {
        setSuccessMessage("Verification code confirmed. Please set your personal password.");
        setError(null);
        setStep(3); // Only after successful backend verification do password fields appear
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || "Invalid or expired verification code";
      if (msg.includes("already been activated") || msg.includes("already active")) {
        setIsAlreadyActive(true);
        setSuccessMessage(msg);
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Resend code handler
  const handleResendCode = async () => {
    if (resendCooldown > 0 || !identifier.trim()) return;
    try {
      setLoading(true);
      setError(null);
      const res = await patientPortalApi.requestPasswordSetup(
        identifier.trim(),
        isResetMode ? "reset" : "activate"
      );
      setSuccessMessage(res.message || "A new verification code has been sent to your registered email address.");
      setResendCooldown(60);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Could not resend verification code");
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Submit New Password
  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setError("Verification code is missing. Please restart verification.");
      setStep(2);
      return;
    }
    if (!isPasswordValid) {
      setError("Password does not satisfy all complexity requirements.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await patientPortalApi.setupPassword({
        identifier: identifier.trim(),
        token: token.trim(),
        newPassword,
      });

      if (res.success) {
        setSuccessMessage(res.message || "Password set successfully! Redirecting to login...");
        setTimeout(() => {
          navigate("/login");
        }, 2000);
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || "Failed to set password";
      if (msg.includes("already been activated") || msg.includes("already active")) {
        setIsAlreadyActive(true);
        setSuccessMessage(msg);
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FB] flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-[Manrope,sans-serif]">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <Logo className="h-14 w-auto max-w-[200px]" iconPosition="left" />
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold text-slate-900">
          {isResetMode ? "Patient Password Reset" : "Patient Account Activation & Password Setup"}
        </h2>
        <p className="mt-1 text-center text-xs text-slate-500">
          {isResetMode
            ? "Reset your password for your Laboratory Patient Portal"
            : "Set up a secure personal password for your Laboratory Patient Portal"}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-sm rounded-2xl border border-slate-200 sm:px-8">
          {isAlreadyActive ? (
            <div className="space-y-4 text-center py-2">
              <div className="mx-auto w-12 h-12 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-[#00488D]">
                <CheckCircle2 size={24} className="text-[#00488D]" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Account Already Active
                </h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  {successMessage || "Your patient portal account has already been activated. Please log in directly with your username and password."}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  If you forgot your password, you can use the Forgot Password option on the login screen.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => navigate("/login")}
                className="w-full bg-[#00488D] hover:bg-[#003870] text-white font-semibold text-sm mt-3"
              >
                Proceed to Login
              </Button>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle size={16} className="text-red-600 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMessage && (
                <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              {step === 1 && (
                /* Step 1: Identifier Entry */
                <form onSubmit={handleRequestToken} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Patient ID, Username, or Registered Email
                    </label>
                    <div className="relative">
                      <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="e.g. PAT051, username, or registered email"
                        className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#00488D]"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Enter the Patient ID printed on your lab slip, your portal username, or the email provided at the counter.
                    </p>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-[#00488D] hover:bg-[#003870] text-white font-semibold text-sm gap-2 mt-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" /> Sending Code...
                      </>
                    ) : (
                      <>
                        Send Verification Code <ArrowRight size={16} />
                      </>
                    )}
                  </Button>
                </form>
              )}

              {step === 2 && (
                /* Step 2: Verification Code Entry & Verify Button */
                <form onSubmit={handleVerifyToken} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Verification Code (6 digits)
                    </label>
                    <div className="relative">
                      <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        maxLength={6}
                        autoFocus
                        value={token}
                        onChange={(e) => setToken(e.target.value.replace(/\D/g, ""))}
                        placeholder="Enter the 6-digit code"
                        className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:border-[#00488D]"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Please enter the 6-digit code sent to your registered email address.
                    </p>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading || token.trim().length !== 6}
                    className="w-full bg-[#00488D] hover:bg-[#003870] text-white font-semibold text-sm gap-2 mt-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" /> Verifying Code...
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={16} /> Verify Token
                      </>
                    )}
                  </Button>

                  <div className="pt-2 flex items-center justify-between text-xs text-slate-500">
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading}
                      onClick={handleResendCode}
                      className="inline-flex items-center gap-1 font-semibold text-[#00488D] hover:underline disabled:text-slate-400 disabled:no-underline"
                    >
                      <RotateCw size={12} className={loading ? "animate-spin" : ""} />
                      {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend code"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setError(null);
                        setSuccessMessage(null);
                      }}
                      className="text-slate-500 hover:text-slate-800"
                    >
                      Change Username / ID
                    </button>
                  </div>
                </form>
              )}

              {step === 3 && (
                /* Step 3: Password Setup - Appears ONLY after successful verification */
                <form onSubmit={handleSetPassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      New Password
                    </label>
                    <div className="relative">
                      <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        autoFocus
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full pl-9 pr-10 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#00488D]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Live Password Rules */}
                  <div className="rounded-lg bg-slate-50 p-3 space-y-1.5 text-[11px]">
                    <div className={`flex items-center gap-1.5 ${rules.length ? "text-emerald-700" : "text-slate-400"}`}>
                      <CheckCircle2 size={12} /> Minimum 8 characters
                    </div>
                    <div className={`flex items-center gap-1.5 ${rules.upper ? "text-emerald-700" : "text-slate-400"}`}>
                      <CheckCircle2 size={12} /> At least 1 uppercase letter (A-Z)
                    </div>
                    <div className={`flex items-center gap-1.5 ${rules.lower ? "text-emerald-700" : "text-slate-400"}`}>
                      <CheckCircle2 size={12} /> At least 1 lowercase letter (a-z)
                    </div>
                    <div className={`flex items-center gap-1.5 ${rules.number ? "text-emerald-700" : "text-slate-400"}`}>
                      <CheckCircle2 size={12} /> At least 1 number (0-9)
                    </div>
                    <div className={`flex items-center gap-1.5 ${rules.special ? "text-emerald-700" : "text-slate-400"}`}>
                      <CheckCircle2 size={12} /> At least 1 special character (!@#$%^&*)
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat new password"
                        className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#00488D]"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading || !isPasswordValid}
                    className="w-full bg-[#00488D] hover:bg-[#003870] text-white font-semibold text-sm gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" /> Saving Password...
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={16} /> {isResetMode ? "Reset Password" : "Set Password & Activate"}
                      </>
                    )}
                  </Button>
                </form>
              )}
            </>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4 text-center">
            <Link
              to="/login"
              className="text-xs font-semibold text-blue-700 hover:text-blue-900"
            >
              Back to Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
