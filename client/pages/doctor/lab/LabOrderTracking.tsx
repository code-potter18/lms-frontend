import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  FlaskConical,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
  XCircle,
} from "lucide-react";
import {
  LabOrderItemRecord,
  LabOrderRecord,
  labOrderApi,
} from "@/api/labOrder.api";
import {
  LabReportEmailDeliveryStatus,
  LabReportRecord,
  LabReportWhatsAppStatus,
  labReportApi,
} from "@/api/labReport.api";
import LabNav from "./labnav";
import { getUser } from "@/utils/token";
import { useToast } from "@/hooks/use-toast";

type StageStatus = "COMPLETED" | "IN_PROGRESS" | "PENDING" | "REJECTED";

interface WorkflowStage {
  label: string;
  status: StageStatus;
  timestamp?: string | null;
  responsible?: string | null;
  detail?: string;
}

interface WhatsAppRecipient {
  patientId: string;
  phoneNumber: string | null;
  recipientError: string | null;
  configured: boolean;
  configurationMessage: string | null;
  consented: boolean;
  status: LabReportWhatsAppStatus;
}

interface EmailRecipient {
  patientId: string;
  emailAddress: string | null;
  recipientError: string | null;
  configured: boolean;
  configurationMessage: string | null;
  consented: boolean;
  status: LabReportEmailDeliveryStatus;
}

/* WhatsApp delivery is retained but disabled unless explicitly enabled. */
const whatsAppEnabled = import.meta.env.VITE_WHATSAPP_ENABLED === "true";

const formatDate = (value?: string | null) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

const calculateAge = (dob?: string | null, fallback?: number | null) => {
  if (typeof fallback === "number" && fallback > 0) return fallback;
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
  return age >= 0 ? age : null;
};

const asStatus = (value?: string | null): string => (value ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
const isItemCompleted = (item: LabOrderItemRecord) =>
  ["COMPLETED", "REPORT_GENERATED", "DELIVERED"].includes(asStatus(item.item_status)) ||
  (item.lab_result ?? []).some((result) =>
    ["COMPLETED", "APPROVED"].includes(asStatus(result.result_status)),
  );

const employeeName = (id?: string | null, name?: string | null) =>
  name || id || "Not recorded";

const latest = (values: (string | null | undefined)[]) => {
  const recorded = values.filter((value): value is string => Boolean(value)).sort();
  return recorded[recorded.length - 1];
};

const stageClasses: Record<StageStatus, string> = {
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  IN_PROGRESS: "border-blue-200 bg-blue-50 text-blue-800",
  PENDING: "border-orange-200 bg-orange-50 text-orange-800",
  REJECTED: "border-red-200 bg-red-50 text-red-800",
};

const stageLabel: Record<StageStatus, string> = {
  COMPLETED: "Completed",
  IN_PROGRESS: "In progress",
  PENDING: "Pending",
  REJECTED: "Rejected / failed",
};

const statusIcon = (status: StageStatus) => {
  if (status === "COMPLETED") return <CheckCircle2 className="h-5 w-5" />;
  if (status === "REJECTED") return <XCircle className="h-5 w-5" />;
  if (status === "IN_PROGRESS") return <Loader2 className="h-5 w-5" />;
  return <Clock3 className="h-5 w-5" />;
};

const getSampleStage = (items: LabOrderItemRecord[]): WorkflowStage => {
  const samples = items.flatMap((item) => item.sample_collection ?? []);
  const rejected = samples.some((sample) => asStatus(sample.collection_status) === "REJECTED") ||
    items.some((item) => ["REJECTED", "CANCELLED"].includes(asStatus(item.item_status)));
  if (rejected) {
    return {
      label: "Sample registration",
      status: "REJECTED",
      detail: samples.find((sample) => sample.rejection_reason)?.rejection_reason ?? "A sample was rejected.",
    };
  }
  if (samples.length === 0) return { label: "Sample registration", status: "PENDING" };
  const hasMissing = items.some((item) => !item.sample_collection?.length);
  return {
    label: "Sample registration",
    status: hasMissing ? "IN_PROGRESS" : "COMPLETED",
    timestamp: latest(samples.map((sample) => sample.collection_datetime)),
    responsible: samples.map((sample) => sample.collected_by).filter(Boolean).join(", ") || null,
    detail: `${samples.length} sample record(s)`,
  };
};

const getVerificationStage = (items: LabOrderItemRecord[]): WorkflowStage => {
  const statuses = items.map((item) => asStatus(item.item_status));
  if (statuses.some((status) => status === "REJECTED" || status === "CANCELLED")) {
    return { label: "Sample verification", status: "REJECTED", detail: "At least one test item was rejected or cancelled." };
  }
  const verified = statuses.filter((status) => ["VERIFIED", "COMPLETED", "REPORT_GENERATED", "DELIVERED"].includes(status)).length;
  if (verified === items.length && items.length > 0) {
    return {
      label: "Sample verification",
      status: "COMPLETED",
      detail: "All test items are recorded as verified.",
    };
  }
  return {
    label: "Sample verification",
    status: verified > 0 ? "IN_PROGRESS" : "PENDING",
    detail: `${verified} of ${items.length} test item(s) verified`,
  };
};

const getTestingStage = (items: LabOrderItemRecord[]): WorkflowStage => {
  const statuses = items.map((item) => asStatus(item.item_status));
  const rejected = statuses.some((status) => status === "REJECTED" || status === "CANCELLED");
  if (rejected) return { label: "Testing", status: "REJECTED", detail: "At least one test item was rejected or cancelled." };
  const complete = items.filter((item) => {
    const status = asStatus(item.item_status);
    return ["COMPLETED", "REPORT_GENERATED", "DELIVERED"].includes(status) ||
      (item.lab_result ?? []).some((result) => ["COMPLETED", "APPROVED"].includes(asStatus(result.result_status)));
  });
  const inProgress = items.filter((item) => {
    const status = asStatus(item.item_status);
    return ["RUNNING", "TESTING", "IN_PROGRESS"].includes(status) || (item.lab_result?.length ?? 0) > 0;
  });
  if (complete.length === items.length && items.length > 0) {
    return {
      label: "Testing",
      status: "COMPLETED",
      timestamp: latest(items.flatMap((item) => item.lab_result ?? []).map((result) => result.verified_datetime)),
      responsible: items.flatMap((item) => item.lab_result ?? []).map((result) => result.verified_by).filter(Boolean).join(", ") || null,
      detail: "All test items have completed result records.",
    };
  }
  return {
    label: "Testing",
    status: inProgress.length > 0 ? "IN_PROGRESS" : "PENDING",
    detail: `${complete.length} of ${items.length} test item(s) completed`,
  };
};

const getReportStage = (items: LabOrderItemRecord[], report: LabReportRecord | null): WorkflowStage => {
  const reportStatus = asStatus(report?.report_status);
  const itemStatuses = items.map((item) => asStatus(item.item_status));
  if (reportStatus === "REJECTED" || itemStatuses.includes("REPORT_REJECTED")) {
    return {
      label: "Report generation",
      status: "REJECTED",
      timestamp: report?.updated_at,
      responsible: report?.approved_by,
      detail: "The report or test result was rejected.",
    };
  }
  if (!report && !itemStatuses.some((status) => status === "REPORT_GENERATED" || status === "DELIVERED")) {
    return { label: "Report generation", status: "PENDING" };
  }
  const approved = Boolean(report?.approved_by || report?.approved_datetime) ||
    itemStatuses.every((status) => ["REPORT_GENERATED", "DELIVERED"].includes(status));
  return {
    label: "Report generation",
    status: approved ? "COMPLETED" : "IN_PROGRESS",
    timestamp: report?.approved_datetime ?? report?.generated_datetime ?? report?.created_at,
    responsible: employeeName(report?.approved_by, report?.employees?.first_name),
    detail: report?.report_status || (approved ? "Approved" : "Generated; awaiting approval"),
  };
};

export default function LabOrderTracking() {
  const { orderId = "" } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const currentUser = useMemo(() => getUser(), []);
  const { toast } = useToast();
  const [order, setOrder] = useState<LabOrderRecord | null>(null);
  const [report, setReport] = useState<LabReportRecord | null>(null);
  const [whatsApp, setWhatsApp] = useState<WhatsAppRecipient | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [whatsAppError, setWhatsAppError] = useState("");
  const [emailDelivery, setEmailDelivery] = useState<EmailRecipient | null>(null);
  const [emailError, setEmailError] = useState("");
  const [sending, setSending] = useState(false);

  const loadOrder = useCallback(async (background = false) => {
    if (!orderId) {
      setError("Order ID is missing.");
      setLoading(false);
      return;
    }
    if (background) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const orderResponse = await labOrderApi.getById(orderId);
      setOrder(orderResponse.data.data);
      let foundReport: LabReportRecord | null = null;
      try {
        const reportResponse = await labReportApi.getByOrderId(orderId);
        foundReport = reportResponse.data.data;
      } catch (requestError) {
        const status = (requestError as { response?: { status?: number } })?.response?.status;
        if (status !== 404) throw requestError;
      }
      setReport(foundReport);
      setWhatsAppError("");
      setEmailError("");
      if (foundReport) {
        try {
          const emailResponse = await labReportApi.getEmailRecipient(foundReport.lab_report_id);
          setEmailDelivery(emailResponse.data.data);
        } catch (requestError) {
          setEmailDelivery(null);
          setEmailError(
            requestError instanceof Error
              ? requestError.message
              : "Email delivery status is unavailable.",
          );
        }
        if (whatsAppEnabled) {
          try {
            const recipientResponse = await labReportApi.getWhatsAppRecipient(foundReport.lab_report_id);
            setWhatsApp(recipientResponse.data.data);
          } catch (requestError) {
            setWhatsApp(null);
            setWhatsAppError(requestError instanceof Error ? requestError.message : "WhatsApp status is unavailable.");
          }
        } else {
          setWhatsApp(null);
        }
      } else {
        setWhatsApp(null);
        setEmailDelivery(null);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load this lab order.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
    const timer = window.setInterval(() => void loadOrder(true), 30000);
    return () => window.clearInterval(timer);
  }, [loadOrder]);

  const items = order?.lab_order_item ?? [];
  const patient = order?.patient_history?.patient_bio_data;
  const patientAge = calculateAge(patient?.patient_dob, patient?.patient_age);
  const fullName = [
    patient?.patient_first_name,
    patient?.patient_middle_name,
    patient?.patient_last_name,
  ].filter(Boolean).join(" ") || "Patient";
  const completedItemCount = items.filter(isItemCompleted).length;
  const hasActiveItem = items.some((item) =>
    ["RUNNING", "TESTING", "VERIFIED", "COLLECTED", "IN_PROGRESS"].includes(asStatus(item.item_status)),
  );
  const overallStatus = items.length === 0
    ? order?.order_status || "Ordered"
    : completedItemCount === items.length
      ? "Completed"
      : completedItemCount > 0 || hasActiveItem
        ? "In progress"
        : "Pending";

  const sampleStage = getSampleStage(items);
  const verificationStage = getVerificationStage(items);
  const testingStage = getTestingStage(items);
  const reportStage = getReportStage(items, report);
  const whatsappStatus = asStatus(whatsApp?.status.status);
  const whatsappStage: WorkflowStage = {
    label: "Report transfer through WhatsApp",
    status: whatsappStatus === "DELIVERED" || whatsappStatus === "READ"
      ? "COMPLETED"
      : whatsappStatus === "FAILED"
        ? "REJECTED"
        : whatsappStatus === "SENDING" || whatsappStatus === "SENT"
          ? "IN_PROGRESS"
          : "PENDING",
    timestamp: whatsApp?.status.updatedAt ?? report?.delivered_datetime,
    responsible: report?.delivered_to,
    detail: whatsApp?.status.status ?? (report?.delivered_datetime ? "Transferred" : "Awaiting approved report"),
  };

  const stages = useMemo<WorkflowStage[]>(() => {
    const workflow: WorkflowStage[] = [
      {
        label: "Patient registration / lab order creation",
        status: order ? "COMPLETED" : "PENDING",
        timestamp: order?.order_datetime ?? order?.created_at,
        responsible: order?.employees
          ? [order.employees.first_name, order.employees.last_name].filter(Boolean).join(" ")
          : order?.doctor_employee_id,
        detail: "Walk-in orders use the existing patient-history relationship; no doctor appointment is required.",
      },
      sampleStage,
      verificationStage,
      testingStage,
      reportStage,
    ];
    if (whatsAppEnabled) workflow.push(whatsappStage);
    return workflow;
  }, [order, sampleStage, verificationStage, testingStage, reportStage, whatsappStage]);

  const sendRetry = async () => {
    if (!report || !whatsApp?.consented || !(report.approved_by || report.approved_datetime)) return;
    if (!window.confirm(`Retry sending the approved report to ${whatsApp.phoneNumber || "the registered WhatsApp number"}?`)) return;
    try {
      setSending(true);
      await labReportApi.sendWhatsApp(report.lab_report_id, true);
      toast({ title: "WhatsApp retry started", description: "The existing delivery service accepted the retry." });
      await loadOrder(true);
    } catch (requestError) {
      toast({
        title: "WhatsApp retry failed",
        description: requestError instanceof Error ? requestError.message : "The existing WhatsApp service could not send the report.",
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <LabNav activeTab="Dashboard" />
        <main className="ml-64 flex min-h-screen items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-800" />
        </main>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-slate-50">
        <LabNav activeTab="Dashboard" />
        <main className="ml-64 p-8">
          <button type="button" onClick={() => navigate("/lab/dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft className="h-4 w-4" /> Lab Dashboard</button>
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">{error || "Order not found."}</div>
        </main>
      </div>
    );
  }

  const retryAllowed =
    Boolean(report?.approved_by || report?.approved_datetime) &&
    Boolean(whatsApp?.consented) &&
    whatsappStatus === "FAILED";

  const emailStatusValue = emailDelivery?.status.status ?? "PENDING";

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <LabNav activeTab="Dashboard" />
      <main className="ml-64 px-6 py-8 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => navigate("/lab/dashboard")} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-800"><ArrowLeft className="h-4 w-4" /> Lab Dashboard</button>
            <button type="button" disabled={refreshing} onClick={() => void loadOrder(true)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh status</button>
          </div>

          <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Order tracking</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">{order.lab_order_id}</h1>
              <p className="mt-1 text-sm text-slate-500">Created {formatDate(order.order_datetime ?? order.created_at)}</p>
            </div>
            <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800">{overallStatus}</span>
          </header>

          <section className="mb-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Patient information</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><dt className="text-slate-500">Patient ID</dt><dd className="font-semibold text-slate-900">{patient?.patient_id ?? order.patient_history?.patient_id ?? "—"}</dd></div>
                <div><dt className="text-slate-500">Name</dt><dd className="font-semibold text-slate-900">{fullName}</dd></div>
                <div><dt className="text-slate-500">Age / Gender</dt><dd className="font-semibold text-slate-900">{patientAge ?? "—"} / {patient?.patient_gender || "—"}</dd></div>
                <div><dt className="text-slate-500">Mobile</dt><dd className="font-semibold text-slate-900">{patient?.patient_primary_mobile || "—"}</dd></div>
                <div><dt className="text-slate-500">WhatsApp</dt><dd className="font-semibold text-slate-900">{whatsApp?.phoneNumber || patient?.patient_primary_mobile || "—"}</dd></div>
                <div><dt className="text-slate-500">Email</dt><dd className="break-all font-semibold text-slate-900">{patient?.patient_email || "—"}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Order information</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><dt className="text-slate-500">Order ID</dt><dd className="font-semibold text-slate-900">{order.lab_order_id}</dd></div>
                <div><dt className="text-slate-500">Created</dt><dd className="font-semibold text-slate-900">{formatDate(order.order_datetime ?? order.created_at)}</dd></div>
                <div><dt className="text-slate-500">Test count</dt><dd className="font-semibold text-slate-900">{items.length}</dd></div>
                <div><dt className="text-slate-500">Status</dt><dd className="font-semibold text-slate-900">{order.order_status || "Ordered"}</dd></div>
              </dl>
            </div>
          </section>

          <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-base font-semibold text-slate-900">Laboratory workflow</h2>
            <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {stages.map((stage, index) => (
                <li key={stage.label} className={`rounded-lg border p-4 ${stageClasses[stage.status]}`}>
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5">{statusIcon(stage.status)}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide opacity-75">Step {index + 1}</p>
                      <h3 className="mt-1 font-semibold">{stage.label}</h3>
                      <p className="mt-1 text-sm font-medium">{stageLabel[stage.status]}</p>
                      <p className="mt-2 text-xs opacity-80">{stage.detail || "No workflow record is available yet."}</p>
                      <p className="mt-2 text-xs">Date: {formatDate(stage.timestamp)}</p>
                      <p className="mt-1 text-xs">Staff: {employeeName(stage.responsible)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900"><FlaskConical className="h-5 w-5 text-blue-700" /> Individual test progress</h2>
            {items.length === 0 ? (
              <p className="text-sm text-slate-500">This order has no test items recorded.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="px-3 py-2">Test</th><th className="px-3 py-2">Sample registration</th><th className="px-3 py-2">Verification</th><th className="px-3 py-2">Testing</th><th className="px-3 py-2">Report</th></tr></thead>
                  <tbody>
                    {items.map((item) => {
                      const status = asStatus(item.item_status);
                      const sample = item.sample_collection?.[0];
                      const rejected = status === "REJECTED" || status === "CANCELLED";
                      const verified = ["VERIFIED", "COMPLETED", "REPORT_GENERATED", "DELIVERED"].includes(status);
                      const testingDone = isItemCompleted(item);
                      const reportDone = status === "REPORT_GENERATED" || status === "DELIVERED" ||
                        (Boolean(report?.approved_by || report?.approved_datetime) &&
                          (item.lab_result ?? []).some((result) => result.lab_report_id === report?.lab_report_id));
                      return (
                        <tr key={item.lab_order_item_id} className="border-b border-slate-100 align-top last:border-0">
                          <td className="px-3 py-3"><p className="font-semibold text-slate-900">{item.lab_test_master?.test_name || item.lab_test_id}</p><p className="mt-1 text-xs text-slate-500">{item.lab_test_master?.test_code || ""} · {item.lab_test_master?.sample_type || item.specimen_type || "Sample type unavailable"}</p><p className="mt-1 text-xs text-slate-500">Barcode: {sample?.barcode || item.barcode || "Not registered"}</p></td>
                          <td className="px-3 py-3"><span className="font-medium">{sample ? sample.collection_status || "Registered" : "Pending"}</span><p className="mt-1 text-xs text-slate-500">{formatDate(sample?.collection_datetime)}</p></td>
                          <td className="px-3 py-3"><span className="font-medium">{rejected ? "Rejected" : verified ? "Verified" : "Pending"}</span><p className="mt-1 text-xs text-slate-500">{verified ? "Verification timestamp is not stored by the current workflow." : "No verification record"}</p></td>
                          <td className="px-3 py-3"><span className="font-medium">{rejected ? "Rejected" : testingDone ? "Completed" : ["RUNNING", "TESTING", "IN_PROGRESS"].includes(status) ? "In progress" : "Pending"}</span><p className="mt-1 text-xs text-slate-500">{(item.lab_result ?? []).length} result record(s)</p></td>
                          <td className="px-3 py-3"><span className="font-medium">{rejected ? "Rejected" : reportDone ? report?.report_status || "Ready" : "Pending"}</span><p className="mt-1 text-xs text-slate-500">{formatDate(report?.generated_datetime)}</p></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {whatsAppEnabled && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900"><MessageCircle className="h-5 w-5 text-green-700" /> WhatsApp report delivery</h2>
            {whatsAppError && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{whatsAppError}</p>}
            {!report ? (
              <p className="text-sm text-slate-500">No lab report is recorded for this order yet.</p>
            ) : (
              <>
                <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  <div><dt className="text-slate-500">Registered WhatsApp number</dt><dd className="font-semibold text-slate-900">{whatsApp?.phoneNumber || patient?.patient_primary_mobile || "—"}</dd></div>
                  <div><dt className="text-slate-500">Patient consent</dt><dd className="font-semibold text-slate-900">{whatsApp ? (whatsApp.consented ? "Consented" : "Not consented") : "Unavailable"}</dd></div>
                  <div><dt className="text-slate-500">Employee approval</dt><dd className="font-semibold text-slate-900">{report.approved_by || report.approved_datetime ? `Approved · ${report.approved_by || "Staff recorded"}` : "Pending"}</dd></div>
                  <div><dt className="text-slate-500">Sending / delivery status</dt><dd className="font-semibold text-slate-900">{whatsApp?.status.status || "Pending"}</dd></div>
                  <div><dt className="text-slate-500">Message ID</dt><dd className="break-all font-semibold text-slate-900">{whatsApp?.status.messageId || "—"}</dd></div>
                  <div><dt className="text-slate-500">Last update</dt><dd className="font-semibold text-slate-900">{formatDate(whatsApp?.status.updatedAt ?? report.delivered_datetime)}</dd></div>
                  <div><dt className="text-slate-500">Sent at</dt><dd className="font-semibold text-slate-900">{formatDate(whatsApp?.status.sentAt)}</dd></div>
                  <div><dt className="text-slate-500">Delivered at</dt><dd className="font-semibold text-slate-900">{formatDate(whatsApp?.status.deliveredAt)}</dd></div>
                  <div><dt className="text-slate-500">Read at</dt><dd className="font-semibold text-slate-900">{formatDate(whatsApp?.status.readAt)}</dd></div>
                </dl>
                {(whatsApp?.status.error || whatsApp?.recipientError || (!whatsApp?.configured && whatsApp?.configurationMessage)) && (
                  <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{whatsApp.status.error || whatsApp.recipientError || whatsApp.configurationMessage}</p>
                )}
                {retryAllowed && (
                  <button type="button" disabled={sending} onClick={() => void sendRetry()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
                    Retry failed delivery
                  </button>
                )}
                {whatsApp && !whatsApp.consented && (
                  <p className="mt-3 text-xs text-amber-700">Sending remains disabled until patient consent is recorded in the existing consent workflow.</p>
                )}
              </>
            )}
          </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900"><Mail className="h-5 w-5 text-blue-700" /> Email report delivery</h2>
            {emailError && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{emailError}</p>}
            {!report ? (
              <p className="text-sm text-slate-500">No lab report is recorded for this order yet.</p>
            ) : (
              <>
                <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  <div><dt className="text-slate-500">Registered email</dt><dd className="break-all font-semibold text-slate-900">{emailDelivery?.emailAddress || patient?.patient_email || "Not recorded"}</dd></div>
                  <div>
                    <dt className="text-slate-500">Delivery status</dt>
                    <dd>
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${
                        emailStatusValue === "SENT"
                          ? "bg-green-100 text-green-800"
                          : emailStatusValue === "FAILED" || emailStatusValue === "UNKNOWN"
                            ? "bg-rose-100 text-rose-700"
                            : emailStatusValue === "PROCESSING"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-100 text-slate-600"
                      }`}>
                        {emailStatusValue}
                      </span>
                    </dd>
                  </div>
                  <div><dt className="text-slate-500">Employee approval</dt><dd className="font-semibold text-slate-900">{report.approved_by || report.approved_datetime ? "Approved" : "Pending"}</dd></div>
                  <div><dt className="text-slate-500">Last update</dt><dd className="font-semibold text-slate-900">{formatDate(emailDelivery?.status.updatedAt)}</dd></div>
                  <div><dt className="text-slate-500">Sent at</dt><dd className="font-semibold text-slate-900">{formatDate(emailDelivery?.status.sentAt)}</dd></div>
                  <div><dt className="text-slate-500">Failed at</dt><dd className="font-semibold text-slate-900">{formatDate(emailDelivery?.status.failedAt)}</dd></div>
                </dl>
                {(emailDelivery?.status.error || emailDelivery?.recipientError || (!emailDelivery?.configured && emailDelivery?.configurationMessage)) && (
                  <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {emailDelivery?.status.error || emailDelivery?.recipientError || emailDelivery?.configurationMessage}
                  </p>
                )}
                {emailStatusValue === "FAILED" && (
                  <button
                    type="button"
                    onClick={() => navigate("/lab/report-transfer")}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    Open Report Transfer to retry
                  </button>
                )}
                {emailStatusValue === "UNKNOWN" && (
                  <p className="mt-3 text-xs text-amber-700">
                    The SMTP outcome is unknown. Automatic retry is blocked to prevent duplicate delivery; verify the mailbox before further action.
                  </p>
                )}
              </>
            )}
          </section>
          <p className="mt-5 text-center text-xs text-slate-400">Signed in as {currentUser?.username || "Lab staff"}</p>
        </div>
      </main>
    </div>
  );
}
