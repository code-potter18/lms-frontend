import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Loader2, Search, UserRound, X } from "lucide-react";
import { branchApi, Branch } from "@/api/branch.api";
import { labOrderApi, labOrderItemApi } from "@/api/labOrder.api";
import { labTestMasterApi, LabTestMasterRecord } from "@/api/labTestMaster.api";
import {
  patientApi,
  PatientContactDuplicate,
  PatientRecord,
  PatientSummary,
} from "@/api/patient.api";
import LabNav from "./labnav";
import { getUser } from "@/utils/token";
import { useToast } from "@/hooks/use-toast";

type PatientMode = "new" | "existing";

interface PatientForm {
  firstName: string;
  middleName: string;
  lastName: string;
  dob: string;
  age: string;
  gender: string;
  mobile: string;
  whatsapp: string;
  email: string;
  address: string;
  area: string;
  district: string;
  state: string;
  pincode: string;
  bloodGroup: string;
  nationality: string;
  maritalStatus: string;
  emergencyName: string;
  emergencyRelation: string;
  emergencyMobile: string;
}

const emptyPatient: PatientForm = {
  firstName: "",
  middleName: "",
  lastName: "",
  dob: "",
  age: "",
  gender: "",
  mobile: "",
  whatsapp: "",
  email: "",
  address: "",
  area: "",
  district: "",
  state: "",
  pincode: "",
  bloodGroup: "",
  nationality: "",
  maritalStatus: "",
  emergencyName: "",
  emergencyRelation: "",
  emergencyMobile: "",
};

const getPatientName = (patient: PatientSummary) =>
  [patient.patient_first_name, patient.patient_middle_name, patient.patient_last_name]
    .filter(Boolean)
    .join(" ");

const getAgeFromDob = (dob: string) => {
  if (!dob) return "";
  const birth = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return "";
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
  ) {
    age--;
  }
  return age >= 0 ? String(age) : "";
};

const normalizePhone = (value: string) => value.replace(/\D/g, "");
const isValidPhone = (value: string) => {
  const digits = normalizePhone(value);
  return digits.length >= 8 && digits.length <= 15;
};

const fieldClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "mb-1.5 block text-sm font-medium text-slate-700";

export default function WalkInRegistration() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const currentUser = useMemo(() => getUser(), []);
  const submitLock = useRef(false);
  const [patientMode, setPatientMode] = useState<PatientMode>("new");
  const [patient, setPatient] = useState<PatientForm>(emptyPatient);
  const [patientSearch, setPatientSearch] = useState("");
  const [patientResults, setPatientResults] = useState<PatientRecord[]>([]);
  const [patientSearchLoading, setPatientSearchLoading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientSummary | null>(null);
  const [createdPatient, setCreatedPatient] = useState<{
    patientId: string;
    username?: string;
    formSnapshot: string;
    summary: PatientSummary;
  } | null>(null);
  const [duplicatePatients, setDuplicatePatients] = useState<PatientContactDuplicate[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [tests, setTests] = useState<LabTestMasterRecord[]>([]);
  const [testSearch, setTestSearch] = useState("");
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    const loadFormData = async () => {
      try {
        setLoading(true);
        setLoadError("");
        const [branchResponse, testResponse] = await Promise.all([
          branchApi.getAll(),
          labTestMasterApi.getAll(),
        ]);
        if (!active) return;
        const branchList = branchResponse.data.data ?? branchResponse.data.branches ?? [];
        const activeTests = (testResponse.data.data ?? []).filter(
          (test) => test.test_status === 1,
        );
        setBranches(branchList);
        setTests(activeTests);
        const currentBranchId = currentUser?.branch_id;
        const preferredBranch = branchList.find(
          (branch) => branch.branch_id === currentBranchId,
        );
        setBranchId(preferredBranch?.branch_id ?? branchList[0]?.branch_id ?? "");
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : "Could not load branches and lab tests.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadFormData();
    return () => {
      active = false;
    };
  }, [currentUser]);

  useEffect(() => {
    if (patientMode !== "existing" || patientSearch.trim().length < 2) {
      setPatientResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        setPatientSearchLoading(true);
        const response = await patientApi.getAllStrict({
          search: patientSearch.trim(),
          limit: 20,
        });
        if (active) setPatientResults(response.data.data.patients);
      } catch (error) {
        if (active) {
          toast({
            title: "Unable to search patients",
            description:
              error instanceof Error
                ? error.message
                : "Confirm your account has patient-read access.",
            variant: "destructive",
          });
        }
      } finally {
        if (active) setPatientSearchLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [patientMode, patientSearch, toast]);

  const selectedTests = useMemo(
    () => tests.filter((test) => selectedTestIds.includes(test.lab_test_id)),
    [tests, selectedTestIds],
  );
  const visibleTests = useMemo(() => {
    const query = testSearch.trim().toLowerCase();
    if (!query) return tests;
    return tests.filter((test) =>
      [test.test_name, test.test_code, test.sample_type]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query)),
    );
  }, [tests, testSearch]);
  const totalAmount = selectedTests.reduce(
    (total, test) => total + Number(test.price ?? 0),
    0,
  );
  const pricingConfigured =
    selectedTests.length > 0 &&
    selectedTests.every((test) => test.price != null && Number.isFinite(Number(test.price)));
  const patientSnapshot = JSON.stringify(patient);

  const updatePatient = (key: keyof PatientForm, value: string) => {
    setPatient((previous) => ({
      ...previous,
      [key]: value,
      ...(key === "dob" ? { age: getAgeFromDob(value) } : {}),
    }));
    setDuplicatePatients([]);
  };

  const choosePatient = (record: PatientSummary) => {
    setSelectedPatient(record);
    setPatientSearch("");
    setPatientResults([]);
  };

  const validate = () => {
    if (!branchId) return "Select a branch.";
    if (selectedTests.length === 0) return "Select at least one laboratory test.";
    if (!currentUser?.employee_id) {
      return "Your staff profile is missing an employee ID; contact an administrator.";
    }
    if (patientMode === "existing") {
      if (!selectedPatient) return "Search for and select an existing patient.";
      return "";
    }
    if (!patient.firstName.trim()) return "Patient first name is required.";
    if (!patient.lastName.trim()) return "Patient last name is required.";
    if (!patient.gender) return "Patient gender is required.";
    if (!patient.dob) return "Date of birth is required.";
    if (!patient.bloodGroup) return "Blood group is required.";
    if (!patient.nationality.trim()) return "Nationality is required.";
    if (!patient.maritalStatus) return "Marital status is required.";
    if (!patient.address.trim()) return "Current address is required.";
    if (!patient.area.trim() || !patient.district.trim() || !patient.state.trim()) {
      return "Area, district, and state are required.";
    }
    if (!/^\d{4,10}$/.test(patient.pincode.trim())) return "Enter a valid pincode.";
    if (!patient.emergencyName.trim() || !patient.emergencyRelation.trim()) {
      return "Emergency contact name and relation are required.";
    }
    if (!isValidPhone(patient.emergencyMobile)) return "Enter a valid emergency contact number.";
    if (!patient.mobile.trim() || !isValidPhone(patient.mobile)) {
      return "Enter a valid patient mobile number.";
    }
    if (patient.whatsapp.trim() && !isValidPhone(patient.whatsapp)) {
      return "Enter a valid WhatsApp number.";
    }
    if (!patient.email.trim()) return "Patient email is required.";
    if (patient.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patient.email.trim())) {
      return "Enter a valid email address.";
    }
    if (patient.dob && !getAgeFromDob(patient.dob)) return "Enter a valid date of birth.";
    return "";
  };

  const findDuplicatePatients = async () => {
    const response = await patientApi.checkContactDuplicates({
      mobile: patient.mobile.trim(),
      email: patient.email.trim(),
      branchId,
    });
    return response.data.data.matches;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current) return;
    const validationMessage = validate();
    if (validationMessage) {
      toast({ title: "Check the registration form", description: validationMessage, variant: "destructive" });
      return;
    }

    submitLock.current = true;
    setSaving(true);
    let orderId: string | undefined;
    let resolvedPatientId =
      patientMode === "existing"
        ? selectedPatient?.patient_id
        : createdPatient?.formSnapshot === patientSnapshot
          ? createdPatient.patientId
          : undefined;
    let createdUsername: string | undefined =
      createdPatient?.formSnapshot === patientSnapshot
        ? createdPatient.username
        : undefined;
    try {
      if (patientMode === "new" && !resolvedPatientId) {
        const duplicates = await findDuplicatePatients();
        if (duplicates.length > 0) {
          setDuplicatePatients(duplicates);
          toast({
            title: "Contact details need review",
            description: duplicates.length === 1
              ? "A patient has matching contact details. Review the match and choose it explicitly, or edit the contact details."
              : "The entered mobile number and email match different patients. Review the matches and choose the correct patient, or edit the contact details.",
            variant: "destructive",
          });
          return;
        }

        const response = await patientApi.create({
          registration_source: "LAB_WALK_IN",
          first_name: patient.firstName.trim(),
          middle_name: patient.middleName.trim() || undefined,
          last_name: patient.lastName.trim() || undefined,
          gender: patient.gender || undefined,
          dob: patient.dob || undefined,
          age: patient.age ? Number(patient.age) : undefined,
          mobile: patient.mobile.trim(),
          alternate_mobile: patient.whatsapp.trim() || undefined,
          blood_group: patient.bloodGroup,
          email: patient.email.trim(),
          marital_status: patient.maritalStatus,
          nationality: patient.nationality.trim(),
          patient_type: "Self",
          current_address: patient.address.trim() || undefined,
          patient_area: patient.area.trim(),
          patient_district: patient.district.trim(),
          patient_state: patient.state.trim(),
          patient_pincode: Number(patient.pincode),
          emergency_name: patient.emergencyName.trim(),
          emergency_relation: patient.emergencyRelation.trim(),
          emergency_mobile: patient.emergencyMobile.trim(),
          branch_id: branchId,
          created_by: currentUser?.role || "LAB",
        });
        resolvedPatientId = response.data.data?.patient?.patient_id;
        createdUsername = response.data.data?.user?.username;
        if (!response.data.success || !resolvedPatientId) {
          throw new Error(response.data.message || "The patient API did not return a patient ID.");
        }
        const summary: PatientSummary = {
          patient_id: resolvedPatientId,
          patient_first_name: response.data.data.patient?.patient_first_name ?? patient.firstName.trim(),
          patient_middle_name: response.data.data.patient?.patient_middle_name ?? (patient.middleName.trim() || null),
          patient_last_name: response.data.data.patient?.patient_last_name ?? (patient.lastName.trim() || null),
          patient_primary_mobile: patient.mobile.trim(),
          patient_email: patient.email.trim(),
        };
        setCreatedPatient({
          patientId: resolvedPatientId,
          username: createdUsername,
          formSnapshot: patientSnapshot,
          summary,
        });
        setDuplicatePatients([]);
        await queryClient.invalidateQueries({ queryKey: ["patients"] });
      }

      if (!resolvedPatientId) throw new Error("Patient ID is unavailable; the lab order was not created.");

      const orderResponse = await labOrderApi.create({
        patient_id: resolvedPatientId,
        doctor_employee_id: currentUser.employee_id,
        branch_id: branchId,
        user_id: currentUser.user_id || undefined,
        priority: "Normal",
        clinical_notes: "Walk-in laboratory registration",
      });
      orderId = orderResponse.data.data.lab_order_id;
      if (!orderId) throw new Error("The lab order API did not return an order ID.");

      const itemResults = await Promise.allSettled(
        selectedTests.map((test) =>
          labOrderItemApi.create({
            lab_order_id: orderId!,
            lab_test_id: test.lab_test_id,
            quantity: 1,
            priority: "Normal",
            branch_id: branchId,
            user_id: currentUser.user_id || undefined,
          }),
        ),
      );
      const failedItems = itemResults.filter((result) => result.status === "rejected");
      if (failedItems.length > 0) {
        const reason = failedItems[0].status === "rejected" ? failedItems[0].reason : null;
        toast({
          title: "Order created with incomplete test selection",
          description: `${selectedTests.length - failedItems.length} of ${selectedTests.length} tests were attached to ${orderId}. ${reason instanceof Error ? reason.message : "Please review the order before continuing."}`,
          variant: "destructive",
        });
        navigate("/lab/dashboard", { state: { createdOrderId: orderId } });
        return;
      }

      const displayUsername = createdUsername || createdPatient?.username;
      toast({
        title: "Walk-in appointment created",
        description: `Patient ID: ${resolvedPatientId}${displayUsername ? ` · Portal Username: ${displayUsername}` : ""} · Order: ${orderId} · ${selectedTests.length} test(s)`,
      });
      navigate("/lab/dashboard", { state: { createdOrderId: orderId } });
    } catch (error) {
      toast({
        title: orderId
          ? "Patient/order registration incomplete"
          : resolvedPatientId
            ? "Patient saved; order creation failed"
            : "Registration failed",
        description: resolvedPatientId && !orderId
          ? `Patient ${resolvedPatientId}${createdUsername || createdPatient?.username ? ` (Portal Username: ${createdUsername || createdPatient?.username})` : ""} remains saved. Retry to create the lab order without registering the patient again. ${error instanceof Error ? error.message : "Please try again."}`
          : error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <LabNav activeTab="Dashboard" />
      <main className="ml-64 min-h-screen px-6 py-8 lg:px-10">
        <div className="mx-auto max-w-5xl">
          <button
            type="button"
            onClick={() => navigate("/lab/dashboard")}
            className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Lab Dashboard
          </button>
          <header className="mb-6">
            <h1 className="text-2xl font-bold text-slate-900">Walk-in Registration</h1>
            <p className="mt-1 text-sm text-slate-500">
              Register or select a patient, then create an order using the existing Lab Master.
            </p>
          </header>

          {loadError && (
            <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {loadError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Patient information</h2>
                  <p className="text-sm text-slate-500">Patient ID is assigned by the existing patient service.</p>
                </div>
                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  {(["new", "existing"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        if (patientMode === mode) return;
                        setPatientMode(mode);
                        setSelectedPatient(null);
                        setPatientSearch("");
                        setPatientResults([]);
                        setDuplicatePatients([]);
                      }}
                      className={`rounded-md px-3 py-1.5 text-sm font-medium ${patientMode === mode ? "bg-white text-blue-800 shadow-sm" : "text-slate-600"}`}
                    >
                      {mode === "new" ? "New patient" : "Existing patient"}
                    </button>
                  ))}
                </div>
              </div>

              {patientMode === "existing" ? (
                <div>
                  <label className={labelClass} htmlFor="patient-search">Search by name, Patient ID, or mobile</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="patient-search"
                      value={patientSearch}
                      onChange={(event) => {
                        setSelectedPatient(null);
                        setPatientSearch(event.target.value);
                      }}
                      className={`${fieldClass} pl-9`}
                      placeholder="Type at least two characters"
                    />
                    {patientSearchLoading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
                  </div>
                  {patientResults.length > 0 && (
                    <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200">
                      {patientResults.map((record) => (
                        <button
                          type="button"
                          key={record.patient_id}
                          onClick={() => choosePatient(record)}
                          className="flex w-full items-center justify-between border-b border-slate-100 px-4 py-3 text-left last:border-0 hover:bg-blue-50"
                        >
                          <span>
                            <span className="block text-sm font-semibold text-slate-900">{getPatientName(record)}</span>
                            <span className="text-xs text-slate-500">{record.patient_id} · {record.patient_primary_mobile || "No mobile"}</span>
                          </span>
                          <UserRound className="h-4 w-4 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  )}
                  {patientMode === "existing" && patientSearch.trim().length >= 2 && !patientSearchLoading && patientResults.length === 0 && (
                    <p className="mt-2 text-sm text-slate-500">No matching patients found.</p>
                  )}
                  {selectedPatient && (
                    <div className="mt-4 flex items-start justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                      <div>
                        <p className="font-semibold text-emerald-900">{getPatientName(selectedPatient)}</p>
                        <p className="mt-1 text-sm text-emerald-800">
                          {selectedPatient.patient_id} · {selectedPatient.patient_primary_mobile || "No mobile"}
                        </p>
                        <p className="mt-1 text-sm text-emerald-800">
                          {selectedPatient.patient_email || "No registered email; an authorized update is required before report delivery."}
                        </p>
                      </div>
                      <button type="button" onClick={() => setSelectedPatient(null)} aria-label="Remove selected patient" className="rounded p-1 text-emerald-800 hover:bg-emerald-100">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="sm:col-span-2">
                    <span className={labelClass}>First name <span className="text-red-600">*</span></span>
                    <input className={fieldClass} value={patient.firstName} onChange={(event) => updatePatient("firstName", event.target.value)} autoComplete="given-name" required />
                  </label>
                  <label>
                    <span className={labelClass}>Middle name</span>
                    <input className={fieldClass} value={patient.middleName} onChange={(event) => updatePatient("middleName", event.target.value)} />
                  </label>
                  <label>
                    <span className={labelClass}>Last name</span>
                    <input className={fieldClass} value={patient.lastName} onChange={(event) => updatePatient("lastName", event.target.value)} autoComplete="family-name" required />
                  </label>
                  <label>
                    <span className={labelClass}>Date of birth</span>
                    <input type="date" max={new Date().toISOString().slice(0, 10)} className={fieldClass} value={patient.dob} onChange={(event) => updatePatient("dob", event.target.value)} required />
                  </label>
                  <label>
                    <span className={labelClass}>Age</span>
                    <input type="number" min="0" max="150" className={fieldClass} value={patient.age} onChange={(event) => updatePatient("age", event.target.value)} readOnly={Boolean(patient.dob)} />
                  </label>
                  <label>
                    <span className={labelClass}>Gender</span>
                    <select className={fieldClass} value={patient.gender} onChange={(event) => updatePatient("gender", event.target.value)} required>
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </label>
                  <label>
                    <span className={labelClass}>Mobile number <span className="text-red-600">*</span></span>
                    <input type="tel" className={fieldClass} value={patient.mobile} onChange={(event) => updatePatient("mobile", event.target.value)} autoComplete="tel" required />
                  </label>
                  <label>
                    <span className={labelClass}>Alternative mobile number</span>
                    <input type="tel" className={fieldClass} value={patient.whatsapp} onChange={(event) => updatePatient("whatsapp", event.target.value)} placeholder="Saved in the existing alternate mobile field" />
                  </label>
                  <label>
                    <span className={labelClass}>Email <span className="text-red-600">*</span></span>
                    <input type="email" className={fieldClass} value={patient.email} onChange={(event) => updatePatient("email", event.target.value)} autoComplete="email" maxLength={254} required />
                  </label>
                  <label>
                    <span className={labelClass}>Blood group <span className="text-red-600">*</span></span>
                    <select className={fieldClass} value={patient.bloodGroup} onChange={(event) => updatePatient("bloodGroup", event.target.value)} required>
                      <option value="">Select blood group</option>
                      {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"].map((group) => <option key={group} value={group}>{group}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className={labelClass}>Nationality <span className="text-red-600">*</span></span>
                    <input className={fieldClass} value={patient.nationality} onChange={(event) => updatePatient("nationality", event.target.value)} required />
                  </label>
                  <label>
                    <span className={labelClass}>Marital status <span className="text-red-600">*</span></span>
                    <select className={fieldClass} value={patient.maritalStatus} onChange={(event) => updatePatient("maritalStatus", event.target.value)} required>
                      <option value="">Select status</option>
                      {["Single", "Married", "Divorced", "Widowed", "Other"].map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </label>
                  <label className="sm:col-span-2 lg:col-span-3">
                    <span className={labelClass}>Current address <span className="text-red-600">*</span></span>
                    <textarea rows={2} className={fieldClass} value={patient.address} onChange={(event) => updatePatient("address", event.target.value)} required />
                  </label>
                  <label>
                    <span className={labelClass}>Area <span className="text-red-600">*</span></span>
                    <input className={fieldClass} value={patient.area} onChange={(event) => updatePatient("area", event.target.value)} required />
                  </label>
                  <label>
                    <span className={labelClass}>District <span className="text-red-600">*</span></span>
                    <input className={fieldClass} value={patient.district} onChange={(event) => updatePatient("district", event.target.value)} required />
                  </label>
                  <label>
                    <span className={labelClass}>State <span className="text-red-600">*</span></span>
                    <input className={fieldClass} value={patient.state} onChange={(event) => updatePatient("state", event.target.value)} required />
                  </label>
                  <label>
                    <span className={labelClass}>Pincode <span className="text-red-600">*</span></span>
                    <input inputMode="numeric" className={fieldClass} value={patient.pincode} onChange={(event) => updatePatient("pincode", event.target.value.replace(/\D/g, "").slice(0, 10))} required />
                  </label>
                  <label>
                    <span className={labelClass}>Emergency contact name <span className="text-red-600">*</span></span>
                    <input className={fieldClass} value={patient.emergencyName} onChange={(event) => updatePatient("emergencyName", event.target.value)} required />
                  </label>
                  <label>
                    <span className={labelClass}>Emergency contact relation <span className="text-red-600">*</span></span>
                    <input className={fieldClass} value={patient.emergencyRelation} onChange={(event) => updatePatient("emergencyRelation", event.target.value)} required />
                  </label>
                  <label>
                    <span className={labelClass}>Emergency contact number <span className="text-red-600">*</span></span>
                    <input type="tel" className={fieldClass} value={patient.emergencyMobile} onChange={(event) => updatePatient("emergencyMobile", event.target.value)} required />
                  </label>
                  {duplicatePatients.length > 0 && (
                    <div className="sm:col-span-2 lg:col-span-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
                      <p className="font-semibold text-amber-950">Review matching patient records</p>
                      <p className="mt-1 text-sm text-amber-900">
                        No patient has been selected and no order will be created yet. Choose the correct existing patient, or edit the contact details and submit again.
                      </p>
                      <ul className="mt-3 space-y-2">
                        {duplicatePatients.map((record) => (
                          <li key={record.patient_id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-white p-3">
                            <span>
                              <span className="block font-medium text-slate-900">{getPatientName(record)}</span>
                              <span className="text-sm text-slate-600">
                                {record.patient_id} · {record.patient_primary_mobile || "No mobile"} · Matches {[
                                  record.matched_by_mobile && "mobile",
                                  record.matched_by_email && "email",
                                ].filter(Boolean).join(" and ")}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                choosePatient(record);
                                setPatientMode("existing");
                                setDuplicatePatients([]);
                              }}
                              className="rounded-md bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                            >
                              Review this patient
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-900">Lab test selection</h2>
                <p className="text-sm text-slate-500">Available tests and prices are loaded from Lab Master.</p>
              </div>
              <label className="relative mb-4 block">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className={`${fieldClass} pl-9`} value={testSearch} onChange={(event) => setTestSearch(event.target.value)} placeholder="Search test name, code, or sample type" />
              </label>
              {loading ? (
                <div className="flex items-center gap-2 py-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading Lab Master…</div>
              ) : visibleTests.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">{tests.length === 0 ? "No active tests are available in Lab Master." : "No tests match your search."}</p>
              ) : (
                <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200">
                  {visibleTests.map((test) => {
                    const checked = selectedTestIds.includes(test.lab_test_id);
                    return (
                      <button
                        type="button"
                        key={test.lab_test_id}
                        onClick={() => setSelectedTestIds((previous) => checked ? previous.filter((id) => id !== test.lab_test_id) : [...previous, test.lab_test_id])}
                        className={`flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-0 hover:bg-blue-50 ${checked ? "bg-blue-50/70" : ""}`}
                      >
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${checked ? "border-blue-700 bg-blue-700 text-white" : "border-slate-300 bg-white"}`}>{checked && <Check className="h-3.5 w-3.5" />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-900">{test.test_name}</span>
                          <span className="text-xs text-slate-500">{test.test_code}{test.sample_type ? ` · ${test.sample_type}` : ""}</span>
                        </span>
                        {test.price != null && <span className="text-sm font-medium text-slate-700">₹{Number(test.price).toFixed(2)}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              {selectedTests.length > 0 && (
                <div className="mt-5">
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">Selected tests ({selectedTests.length})</h3>
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {selectedTests.map((test) => (
                      <li key={test.lab_test_id} className="flex items-center gap-3 px-4 py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-slate-900">{test.test_name}</span>
                          <span className="text-xs text-slate-500">{test.sample_type || "Sample type not configured"}</span>
                        </span>
                        {test.price != null && <span className="text-sm text-slate-700">₹{Number(test.price).toFixed(2)}</span>}
                        <button type="button" onClick={() => setSelectedTestIds((previous) => previous.filter((id) => id !== test.lab_test_id))} aria-label={`Remove ${test.test_name}`} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><X className="h-4 w-4" /></button>
                      </li>
                    ))}
                    {pricingConfigured && (
                      <li className="flex justify-between bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900">
                        <span>Total</span>
                        <span>₹{totalAmount.toFixed(2)}</span>
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <label className={labelClass} htmlFor="walk-in-branch">Branch <span className="text-red-600">*</span></label>
              <select id="walk-in-branch" className={fieldClass} value={branchId} onChange={(event) => {
                setBranchId(event.target.value);
                setDuplicatePatients([]);
              }} required>
                <option value="">Select branch</option>
                {branches.map((branch) => <option key={branch.branch_id} value={branch.branch_id}>{branch.branch_name || branch.branch_id}</option>)}
              </select>
            </section>

            {createdPatient?.formSnapshot === patientSnapshot && patientMode === "new" && (
              <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
                Patient {createdPatient.patientId} has been registered{createdPatient.username ? ` with Portal Username: ${createdPatient.username}` : ""}. If order creation failed, retrying will reuse this record.
              </p>
            )}

            <div className="flex justify-end gap-3 pb-8">
              <button type="button" onClick={() => navigate("/lab/dashboard")} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">Cancel</button>
              <button type="submit" disabled={saving || loading || Boolean(loadError) || tests.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-[#0b4a8b] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#083b70] disabled:cursor-not-allowed disabled:opacity-60">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {saving ? "Creating…" : "Create Appointment"}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
