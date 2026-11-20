import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
} from "lucide-react";
import { Logo } from "@/components/hms/Logo";
import { Button } from "@/components/ui/button";
import { patientPortalApi } from "@/api/patientPortal.api";

export default function SetPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [identifier, setIdentifier] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [devTokenNotice, setDevTokenNotice] = useState<string | null>(null);

  // Password rules validation
  const rules = {
    length: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[!@#$%^&*(),.?":{}|<>]/.test(newPassword),
  };
  const isPasswordValid = Object.values(rules).every(Boolean);

  const handleRequestToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError("Please enter your Patient ID or registered email.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await patientPortalApi.requestPasswordSetup(identifier.trim());
      if (res.success) {
        setSuccessMessage(res.message);
        if (res.devToken) {
          setDevTokenNotice(res.devToken);
          setToken(res.devToken);
        }
        setStep(2);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Could not find patient record");
    } finally {
      setLoading(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setError("Please enter the verification token.");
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
        setSuccessMessage(res.message);
        setTimeout(() => {
          navigate("/login");
        }, 2500);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Failed to set password");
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
          Patient Account Activation
        </h2>
        <p className="mt-1 text-center text-xs text-slate-500">
          Set up a secure personal password for your Laboratory Patient Portal
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-sm rounded-2xl border border-slate-200 sm:px-8">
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

          {devTokenNotice && (
            <div className="mb-5 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-[#00488D]">
              <span className="font-bold">Your Verification Token:</span>{" "}
              <span className="font-mono text-sm font-extrabold tracking-widest">{devTokenNotice}</span>
            </div>
          )}

          {step === 1 ? (
            /* Step 1: Identifier Entry */
            <form onSubmit={handleRequestToken} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Patient ID or Registered Email
                </label>
                <div className="relative">
                  <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. PAT051 or your registered email"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#00488D]"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Enter the Patient ID printed on your lab invoice/barcode slip, or the email provided at the counter.
                </p>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-[#00488D] hover:bg-[#003870] text-white font-semibold text-sm gap-2 mt-2"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Verifying...
                  </>
                ) : (
                  <>
                    Continue <ArrowRight size={16} />
                  </>
                )}
              </Button>
            </form>
          ) : (
            /* Step 2: Token and New Password */
            <form onSubmit={handleSetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Verification Token (6 digits)
                </label>
                <div className="relative">
                  <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Enter the 6-digit code"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm font-mono tracking-wider text-slate-900 focus:outline-none focus:border-[#00488D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full pl-9 pr-10 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#00488D]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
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
                    <ShieldCheck size={16} /> Set Password & Activate
                  </>
                )}
              </Button>
            </form>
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
