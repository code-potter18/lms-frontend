import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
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
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { patientPortalApi, PatientProfile } from "@/api/patientPortal.api";

export default function PatientProfilePage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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

  useEffect(() => {
    fetchProfile();
  }, []);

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
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Failed to load profile");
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

      const payload: any = {
        patient_email: formData.patient_email,
        patient_alternate_mobile: formData.patient_alternate_mobile,
        patient_address: formData.patient_address,
        patient_area: formData.patient_area,
        patient_district: formData.patient_district,
        patient_state: formData.patient_state,
        patient_pincode: formData.patient_pincode ? Number(formData.patient_pincode) : undefined,
        emergency_contact_name: formData.emergency_contact_name,
        emergency_contact_relation: formData.emergency_contact_relation,
        emergency_contact_number: formData.emergency_contact_number,
        operation_id: `OP_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      };

      const res = await patientPortalApi.updateProfile(payload);
      if (res.success) {
        setSuccessMessage("Contact details updated successfully.");
        await fetchProfile();
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Could not update profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#00488D]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Profile</h1>
          <p className="text-sm text-slate-500 mt-1">
            Review your registered clinical demographics and manage your authorized contact information.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigate("/patient/dashboard")}
          className="self-start sm:self-auto text-xs text-slate-600 gap-1.5"
        >
          <ArrowLeft size={14} /> Back to Dashboard
        </Button>
      </div>

      {successMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
          <AlertCircle size={18} className="text-red-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: Official Clinical Demographics (Read-Only) */}
        <div className="lg:col-span-1 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-center text-center">
              <div className="h-20 w-20 rounded-full bg-[#00488D] text-white flex items-center justify-center text-2xl font-bold shadow-md">
                {(profile?.patient_first_name?.[0] || "P").toUpperCase()}
                {(profile?.patient_last_name?.[0] || "").toUpperCase()}
              </div>
              <h2 className="mt-4 text-xl font-bold text-slate-900">{profile?.full_name}</h2>
              <span className="mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-[#00488D]">
                {profile?.patient_id}
              </span>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-5 space-y-3.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Gender</span>
                <span className="font-semibold text-slate-800">{profile?.patient_gender || "Not specified"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Age / DOB</span>
                <span className="font-semibold text-slate-800">
                  {profile?.patient_age ? `${profile.patient_age} yrs` : "N/A"}
                  {profile?.patient_dob && ` (${profile.patient_dob})`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Blood Group</span>
                <span className="font-semibold text-slate-800">{profile?.patient_blood_group || "Not recorded"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Registered Branch</span>
                <span className="font-semibold text-slate-800">{profile?.branch_name || "Main Laboratory"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Registration Date</span>
                <span className="font-semibold text-slate-800">
                  {profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : "N/A"}
                </span>
              </div>
            </div>

            <div className="mt-6 rounded-lg bg-slate-50 p-3 text-xs text-slate-500 flex items-start gap-2">
              <ShieldCheck size={16} className="text-[#00488D] flex-shrink-0 mt-0.5" />
              <span>
                Official diagnostic demographics can only be changed by an authorized lab registrar at the reception desk.
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Editable Contact Details Form */}
        <div className="lg:col-span-2">
          <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-900">Communication & Delivery Details</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ensure your email and mobile are accurate so approved reports reach you directly.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Mobile Number (Verified)
                </label>
                <input
                  type="text"
                  disabled
                  value={profile?.patient_primary_mobile || ""}
                  className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 cursor-not-allowed"
                />
                <span className="text-[10px] text-slate-400">Primary phone can only be edited at the counter</span>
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
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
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
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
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
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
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
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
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
                  placeholder="District"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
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
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h4 className="text-sm font-bold text-slate-900 mb-3">Emergency Contact Information</h4>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
                  <input
                    type="text"
                    value={formData.emergency_contact_name}
                    onChange={(e) => handleInputChange("emergency_contact_name", e.target.value)}
                    placeholder="Emergency contact"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Relationship</label>
                  <input
                    type="text"
                    value={formData.emergency_contact_relation}
                    onChange={(e) => handleInputChange("emergency_contact_relation", e.target.value)}
                    placeholder="e.g. Spouse, Parent"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Mobile</label>
                  <input
                    type="tel"
                    value={formData.emergency_contact_number}
                    onChange={(e) => handleInputChange("emergency_contact_number", e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#00488D] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3">
              <Button
                type="submit"
                disabled={saving}
                className="bg-[#00488D] hover:bg-[#003870] text-white gap-2 font-semibold text-sm"
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save size={16} /> Save Changes
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
