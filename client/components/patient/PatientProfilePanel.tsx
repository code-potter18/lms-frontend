import React, { useEffect, useState, useRef } from "react";
import {
  X,
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Save,
  Loader2,
  Building2,
  ShieldCheck,
  HeartPulse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { patientPortalApi, PatientProfile } from "@/api/patientPortal.api";

interface PatientProfilePanelProps {
  isOpen: boolean;
  onClose: () => void;
  onProfileUpdated?: (profile: PatientProfile) => void;
}

export const PatientProfilePanel: React.FC<PatientProfilePanelProps> = ({
  isOpen,
  onClose,
  onProfileUpdated,
}) => {
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);

  // Form editable state
  const [formData, setFormData] = useState({
    patient_email: "",
    patient_alternate_mobile: "",
    patient_address: "",
    patient_area: "",
    patient_district: "",
    patient_state: "",
    patient_pincode: "",
    emergency_contact_name: "",
    emergency_contact_relation: "",
    emergency_contact_number: "",
  });

  // Fetch profile whenever panel is opened
  useEffect(() => {
    if (isOpen) {
      fetchProfile();
    } else {
      setError(null);
      setSuccessMessage(null);
    }
  }, [isOpen]);

  // Handle ESC key to close panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await patientPortalApi.getProfile();
      if (res.success && res.data) {
        setProfile(res.data);
        setFormData({
          patient_email: res.data.patient_email || "",
          patient_alternate_mobile: res.data.patient_alternate_mobile || "",
          patient_address: res.data.patient_address || "",
          patient_area: res.data.patient_area || "",
          patient_district: res.data.patient_district || "",
          patient_state: res.data.patient_state || "",
          patient_pincode: res.data.patient_pincode ? String(res.data.patient_pincode) : "",
          emergency_contact_name: res.data.emergency_contact_name || "",
          emergency_contact_relation: res.data.emergency_contact_relation || "",
          emergency_contact_number: res.data.emergency_contact_number || "",
        });
        if (onProfileUpdated) {
          onProfileUpdated(res.data);
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Failed to load patient profile.");
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setSuccessMessage(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      setSuccessMessage(null);

      const payload: Partial<PatientProfile> & { operation_id?: string } = {
        patient_email: formData.patient_email.trim() || undefined,
        patient_alternate_mobile: formData.patient_alternate_mobile.trim() || undefined,
        patient_address: formData.patient_address.trim() || undefined,
        patient_area: formData.patient_area.trim() || undefined,
        patient_district: formData.patient_district.trim() || undefined,
        patient_state: formData.patient_state.trim() || undefined,
        patient_pincode: formData.patient_pincode ? Number(formData.patient_pincode) : undefined,
        emergency_contact_name: formData.emergency_contact_name.trim() || undefined,
        emergency_contact_relation: formData.emergency_contact_relation.trim() || undefined,
        emergency_contact_number: formData.emergency_contact_number.trim() || undefined,
        operation_id: `OP_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      };

      const res = await patientPortalApi.updateProfile(payload);
      if (res.success) {
        setSuccessMessage("Contact details updated successfully.");
        await fetchProfile();
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  // Compute display initials
  const initials = profile?.patient_first_name
    ? ((profile.patient_first_name[0] || "P") + (profile.patient_last_name?.[0] || profile.patient_first_name[1] || "A")).toUpperCase()
    : "PA";

  const fullName = profile?.full_name ||
    (profile?.patient_first_name ? `${profile.patient_first_name} ${profile.patient_last_name || ""}`.trim() : "Patient");

  return (
    <div className="fixed inset-0 z-50 overflow-hidden font-[Manrope,sans-serif]" role="dialog" aria-modal="true">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel container */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-4 sm:pl-10">
        <div
          ref={panelRef}
          className="w-screen max-w-2xl bg-white shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-300"
        >
          {/* Panel Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-[#00488D] text-white flex items-center justify-center font-bold text-sm shadow-sm">
                {initials}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 leading-tight">My Profile</h2>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-slate-500">{fullName}</span>
                  {profile?.patient_id && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-100 text-[#00488D]">
                      {profile.patient_id}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-[#00488D]"
                aria-label="Close Profile Panel"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Panel Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {loading ? (
              <div className="flex h-72 flex-col items-center justify-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-[#00488D]" />
                <span className="text-sm text-slate-500">Loading your profile...</span>
              </div>
            ) : (
              <>
                {successMessage && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs sm:text-sm font-medium text-emerald-800">
                    <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
                    <span>{successMessage}</span>
                  </div>
                )}

                {error && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs sm:text-sm font-medium text-red-800">
                    <AlertCircle size={18} className="text-red-600 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Section 1: Demographics Card (Read-Only) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <HeartPulse size={16} className="text-[#00488D]" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Clinical Demographics
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                      Verified Identity
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3.5 text-xs">
                    <div>
                      <span className="block text-slate-500 font-medium">Patient Name</span>
                      <span className="font-semibold text-slate-900 text-sm mt-0.5 block truncate">
                        {fullName}
                      </span>
                    </div>

                    <div>
                      <span className="block text-slate-500 font-medium">Patient ID</span>
                      <span className="font-semibold text-[#00488D] text-sm mt-0.5 block">
                        {profile?.patient_id || "N/A"}
                      </span>
                    </div>

                    <div>
                      <span className="block text-slate-500 font-medium">Gender</span>
                      <span className="font-semibold text-slate-800 mt-0.5 block">
                        {profile?.patient_gender || "Not specified"}
                      </span>
                    </div>

                    <div>
                      <span className="block text-slate-500 font-medium">Age / DOB</span>
                      <span className="font-semibold text-slate-800 mt-0.5 block">
                        {profile?.patient_age ? `${profile.patient_age} yrs` : "N/A"}
                        {profile?.patient_dob ? ` (${profile.patient_dob})` : ""}
                      </span>
                    </div>

                    <div>
                      <span className="block text-slate-500 font-medium">Blood Group</span>
                      <span className="font-semibold text-slate-800 mt-0.5 block">
                        {profile?.patient_blood_group || "Not recorded"}
                      </span>
                    </div>

                    <div>
                      <span className="block text-slate-500 font-medium">Registered Branch</span>
                      <span className="font-semibold text-slate-800 mt-0.5 block truncate">
                        {profile?.branch_name || "Main Laboratory"}
                      </span>
                    </div>

                    <div className="col-span-2 sm:col-span-3">
                      <span className="block text-slate-500 font-medium">Registration Date</span>
                      <span className="font-semibold text-slate-800 mt-0.5 block">
                        {profile?.created_at ? new Date(profile.created_at).toLocaleDateString(undefined, {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        }) : "N/A"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg bg-blue-50/70 p-2.5 text-[11px] text-slate-600 flex items-start gap-2 border border-blue-100">
                    <ShieldCheck size={15} className="text-[#00488D] flex-shrink-0 mt-0.5" />
                    <span>
                      Official diagnostic demographics can only be changed by an authorized lab registrar at the reception desk.
                    </span>
                  </div>
                </div>

                {/* Form: Editable Contact Details & Emergency Information */}
                <form id="patient-profile-form" onSubmit={handleSave} className="space-y-6">
                  {/* Section 2: Communication Details */}
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Communication & Delivery Details</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Ensure your email and mobile are accurate so approved reports reach you directly.
                      </p>
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Primary Mobile Number (Verified)
                        </label>
                        <input
                          type="text"
                          disabled
                          value={profile?.patient_primary_mobile || ""}
                          className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-500 cursor-not-allowed"
                        />
                        <span className="text-[10px] text-slate-400 mt-0.5 block">Primary phone can only be edited at the counter</span>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email Address (Report Delivery)
                        </label>
                        <input
                          type="email"
                          value={formData.patient_email}
                          onChange={(e) => handleInputChange("patient_email", e.target.value)}
                          placeholder="patient@example.com"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Alternate Mobile / WhatsApp
                        </label>
                        <input
                          type="tel"
                          value={formData.patient_alternate_mobile}
                          onChange={(e) => handleInputChange("patient_alternate_mobile", e.target.value)}
                          placeholder="Optional alternate mobile"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Area / Locality
                        </label>
                        <input
                          type="text"
                          value={formData.patient_area}
                          onChange={(e) => handleInputChange("patient_area", e.target.value)}
                          placeholder="Locality or colony"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Residential Address
                        </label>
                        <input
                          type="text"
                          value={formData.patient_address}
                          onChange={(e) => handleInputChange("patient_address", e.target.value)}
                          placeholder="Door number, street address"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          District / City
                        </label>
                        <input
                          type="text"
                          value={formData.patient_district}
                          onChange={(e) => handleInputChange("patient_district", e.target.value)}
                          placeholder="District / City"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Pincode
                        </label>
                        <input
                          type="text"
                          value={formData.patient_pincode}
                          onChange={(e) => handleInputChange("patient_pincode", e.target.value)}
                          placeholder="6-digit postal code"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Emergency Contact Details */}
                  <div className="border-t border-slate-100 pt-5 space-y-4">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Emergency Contact Information</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Contact person in the event of critical clinical alerts or urgent collection updates.
                      </p>
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Contact Name
                        </label>
                        <input
                          type="text"
                          value={formData.emergency_contact_name}
                          onChange={(e) => handleInputChange("emergency_contact_name", e.target.value)}
                          placeholder="Contact person"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Relationship
                        </label>
                        <input
                          type="text"
                          value={formData.emergency_contact_relation}
                          onChange={(e) => handleInputChange("emergency_contact_relation", e.target.value)}
                          placeholder="e.g. Spouse, Parent"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Emergency Mobile
                        </label>
                        <input
                          type="tel"
                          value={formData.emergency_contact_number}
                          onChange={(e) => handleInputChange("emergency_contact_number", e.target.value)}
                          placeholder="10-digit mobile"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#00488D] focus:ring-1 focus:ring-[#00488D] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </form>
              </>
            )}
          </div>

          {/* Panel Footer Actions */}
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3 flex-shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="text-xs text-slate-700 border-slate-300 hover:bg-slate-100"
            >
              Close
            </Button>

            <Button
              type="submit"
              form="patient-profile-form"
              size="sm"
              disabled={loading || saving}
              className="bg-[#00488D] hover:bg-[#003870] text-white gap-1.5 font-semibold text-xs shadow-sm"
            >
              {saving ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Save size={14} /> Save Changes
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
