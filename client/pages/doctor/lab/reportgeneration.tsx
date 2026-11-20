import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Printer,
  FlaskConical,
} from "lucide-react";
import {
  generateLabReportPdf,
  downloadLabReportPdf,
  openLabReportPdfPreview,
  resolveStandardParameterUnit,
  resolveStandardParameterRefRange,
} from "@/utils/labReportPdf";
import { getUser, remove } from "@/utils/token";
import { toast } from "@/hooks/use-toast";
import LabNav from "./labnav";
import { LabNotificationBell } from "@/components/hms/LabNotificationBell";
import { UserProfileDropdown } from "@/components/ui/User_profile_dropdown";
import { labOrderApi, labOrderItemApi, labResultApi, LabOrderRecord, LabOrderItemRecord } from "@/api/labOrder.api";
import { patientApi, PatientRecord } from "@/api/patient.api";
import { labReportApi, LabReportRecord, parseReportComment } from "@/api/labReport.api";
import {
  INITIAL_TESTING_SAMPLES,
  TestingSampleItem,
  formatGenderReferenceRange,
  evaluateAbnormalFlag,
} from "./testingsamples";

export interface QualityCheckParameter {
  id: string;
  parameter: string;
  result: string;
  unit: string;
  referenceRange: string;
  status: "Normal" | "Abnormal" | "Critical";
  approved: boolean;
  testName?: string;
  observedValue?: string;
}

export interface ReportItem {
  id: string;
  reportId: string;
  requestId: string;
  labOrderId?: string;
  labOrderItemId?: string;
  labOrderItemIds?: string[];
  testNames?: string[];
  pendingTests?: string[];
  isCombined?: boolean;
  barcode?: string;
  sampleId: string;
  patientId: string;
  patientPid?: string;
  patientName: string;
  patientAgeGender?: string;
  patientAvatar?: string;
  patientEmail: string;
  doctorName: string;
  doctorEmail: string;
  testPanel: string;
  generatedDate: string;
  completedDate: string;
  completedBy: string;
  sampleType: string;
  status: "GENERATED" | "REVIEWED" | "UNDER_REVIEW" | "DRAFT" | "CRITICAL";
  findingsSummary: string;
  parameters: QualityCheckParameter[];
  overallDecision?: "Approved" | "Rejected" | "Pending";
  reviewComments?: string;
  clinicalCorrelation?: string;
  approvalRemarks?: string;
  approverName?: string;
  approverRole?: string;
  approvalDate?: string;
  signatureUrl?: string | null;
  reportFile?: string | null;
  sentOn?: string;
  deliveredOn?: string;
  persisted?: boolean;
  portalDeliveredOn?: string;
  targetDate?: string;
  targetDateIso?: string;
  isWalkIn?: boolean;
}

const normalizeToIsoDate = (value?: string | null): string | null => {
  if (!value || value === "—") return null;
  const str = String(value).trim();
  const ymdMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`;
  const dmy4Match = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy4Match) {
    return `${dmy4Match[3]}-${dmy4Match[2].padStart(2, "0")}-${dmy4Match[1].padStart(2, "0")}`;
  }
  const dmy2Match = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2})$/);
  if (dmy2Match) {
    return `20${dmy2Match[3]}-${dmy2Match[2].padStart(2, "0")}-${dmy2Match[1].padStart(2, "0")}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return null;
};

const formatTargetDate = (value?: string | null): string => {
  if (!value) return "—";
  const iso = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  const d = new Date(value);
  if (!Number.isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    return `${day}-${month}-${d.getFullYear()}`;
  }
  return String(value);
};

const isReportOverdue = (r?: ReportItem | null): boolean => {
  if (!r || r.status === "GENERATED") return false;
  const todayIso = new Date().toISOString().slice(0, 10);
  const iso = r.targetDateIso || (r.targetDate ? normalizeToIsoDate(r.targetDate) : null);
  if (!iso) return false;
  return iso < todayIso;
};

const compareReportItems = (a: ReportItem, b: ReportItem): number => {
  // 1. Show reports that are UNDER_REVIEW at the top
  const isUnderReviewA = a.status === "UNDER_REVIEW" ? 1 : 0;
  const isUnderReviewB = b.status === "UNDER_REVIEW" ? 1 : 0;
  if (isUnderReviewA !== isUnderReviewB) {
    return isUnderReviewB - isUnderReviewA;
  }

  // 2. Overdue priority
  const overdueA = isReportOverdue(a) ? 1 : 0;
  const overdueB = isReportOverdue(b) ? 1 : 0;
  if (overdueA !== overdueB) {
    return overdueB - overdueA;
  }

  // 3. Fallback: by ID descending / requestId descending
  return (b.id || b.reportId || "").localeCompare(a.id || a.reportId || "");
};

export const DEFAULT_QC_PARAMETERS: QualityCheckParameter[] = [
  {
    id: "qc-cbc-1",
    parameter: "Hemoglobin",
    result: "14.2",
    unit: "g/dL",
    referenceRange: "13-17 g/dL",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-2",
    parameter: "Total WBC count (TC)",
    result: "6800",
    unit: "cells/µL",
    referenceRange: "4000 - 11000",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-3",
    parameter: "RBC count",
    result: "4.82",
    unit: "million/µL",
    referenceRange: "4.5-5.5 million/µL",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-4",
    parameter: "PCV / HCT",
    result: "43.1",
    unit: "%",
    referenceRange: "40-50 %",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-5",
    parameter: "MCV",
    result: "87.6",
    unit: "fL",
    referenceRange: "83 - 101",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-6",
    parameter: "MCH",
    result: "29.1",
    unit: "pg",
    referenceRange: "27 - 32",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-7",
    parameter: "MCHC",
    result: "33.0",
    unit: "g/dL",
    referenceRange: "31.5 - 34.5",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-8",
    parameter: "RDW-CV",
    result: "12.8",
    unit: "%",
    referenceRange: "11.6 - 14",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-9",
    parameter: "Platelet count",
    result: "235000",
    unit: "cells/µL",
    referenceRange: "150000 - 410000",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-10",
    parameter: "MPV",
    result: "9.2",
    unit: "fL",
    referenceRange: "7.5 - 11.5",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-11",
    parameter: "Neutrophils",
    result: "58",
    unit: "%",
    referenceRange: "40 - 80",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-12",
    parameter: "Lymphocytes",
    result: "32",
    unit: "%",
    referenceRange: "20 - 40",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-13",
    parameter: "Eosinophils",
    result: "3",
    unit: "%",
    referenceRange: "1 - 6",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-14",
    parameter: "Monocytes",
    result: "6",
    unit: "%",
    referenceRange: "2 - 10",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-15",
    parameter: "Basophils",
    result: "1",
    unit: "%",
    referenceRange: "0 - 2",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-16",
    parameter: "Absolute Neutrophil Count (ANC)",
    result: "3944",
    unit: "cells/µL",
    referenceRange: "2000 - 7000",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-17",
    parameter: "Absolute Lymphocyte Count",
    result: "2176",
    unit: "cells/µL",
    referenceRange: "1000 - 3000",
    status: "Normal",
    approved: false,
  },
  {
    id: "qc-cbc-18",
    parameter: "Absolute Eosinophil Count",
    result: "204",
    unit: "cells/µL",
    referenceRange: "20 - 500",
    status: "Normal",
    approved: false,
  },
];

export function getDefaultQCParametersForPanel(testName: string): QualityCheckParameter[] {
  const lower = (testName || "").toLowerCase().trim();

  // 1. Single analyte tests: return strictly their own single parameter
  if (/^(bilirubin|total bilirubin|serum bilirubin)$/i.test(lower)) {
    return [
      { id: "qc-bil-1", parameter: "Total Bilirubin", result: "0.8", unit: "mg/dL", referenceRange: "0.3 - 1.2", status: "Normal", approved: false },
    ];
  }
  if (/^(direct bilirubin|bilirubin direct)$/i.test(lower)) {
    return [
      { id: "qc-bil-dir", parameter: "Direct Bilirubin", result: "0.2", unit: "mg/dL", referenceRange: "0 - 0.3", status: "Normal", approved: false },
    ];
  }
  if (/^(tsh|thyroid stimulating hormone)$/i.test(lower)) {
    return [
      { id: "qc-tsh-1", parameter: "TSH", result: "2.85", unit: "µIU/mL", referenceRange: "0.4 - 4.2", status: "Normal", approved: false },
    ];
  }
  if (/^(total t3|t3)$/i.test(lower)) {
    return [
      { id: "qc-t3-1", parameter: "Total T3", result: "1.2", unit: "ng/dL", referenceRange: "80 - 200", status: "Normal", approved: false },
    ];
  }
  if (/^(total t4|t4)$/i.test(lower)) {
    return [
      { id: "qc-t4-1", parameter: "Total T4", result: "8.5", unit: "µg/dL", referenceRange: "5.1 - 14.1", status: "Normal", approved: false },
    ];
  }
  if (/^(creatinine|serum creatinine)$/i.test(lower)) {
    return [
      { id: "qc-cr-1", parameter: "Creatinine", result: "0.9", unit: "mg/dL", referenceRange: "M 0.7–1.3; F 0.6–1.1", status: "Normal", approved: false },
    ];
  }
  if (/^(uric acid|serum uric acid)$/i.test(lower)) {
    return [
      { id: "qc-ua-1", parameter: "Uric Acid", result: "4.8", unit: "mg/dL", referenceRange: "M 3.5–7.2; F 2.6–6", status: "Normal", approved: false },
    ];
  }
  if (/^(calcium|serum calcium|total calcium)$/i.test(lower)) {
    return [
      { id: "qc-ca-1", parameter: "Calcium (Ca)", result: "9.4", unit: "mg/dL", referenceRange: "8.5 - 10.5", status: "Normal", approved: false },
    ];
  }
  if (/^(total cholesterol|cholesterol)$/i.test(lower)) {
    return [
      { id: "qc-chol-1", parameter: "Total Cholesterol", result: "185", unit: "mg/dL", referenceRange: "< 200", status: "Normal", approved: false },
    ];
  }
  if (/^(triglycerides|triglyceride)$/i.test(lower)) {
    return [
      { id: "qc-tg-1", parameter: "Triglycerides", result: "140", unit: "mg/dL", referenceRange: "< 150", status: "Normal", approved: false },
    ];
  }
  if (/^(wbc|total wbc count|total wbc count \(tc\)|wbc count|white blood cell count)$/i.test(lower)) {
    return [
      { id: "qc-wbc-1", parameter: "Total WBC count (TC)", result: "6.80", unit: "cells/µL", referenceRange: "4000 - 11000", status: "Normal", approved: false },
    ];
  }
  if (/^(platelet count|platelets|platelet)$/i.test(lower)) {
    return [
      { id: "qc-plt-1", parameter: "Platelet count", result: "235000", unit: "cells/µL", referenceRange: "150000 - 410000", status: "Normal", approved: false },
    ];
  }
  if (/^(esr|erythrocyte sedimentation rate)$/i.test(lower)) {
    return [
      { id: "qc-esr-1", parameter: "ESR (1st hour)", result: "12", unit: "mm/hr", referenceRange: "M 0–15; F 0–20", status: "Normal", approved: false },
    ];
  }
  if (/^(glucose random|random blood sugar|rbs)$/i.test(lower)) {
    return [
      { id: "qc-glu-r", parameter: "Random Blood Sugar", result: "105", unit: "mg/dL", referenceRange: "70 - 140", status: "Normal", approved: false },
    ];
  }
  if (/^(glucose fasting|fasting blood sugar|fbs)$/i.test(lower)) {
    return [
      { id: "qc-glu-f", parameter: "Fasting Blood Sugar", result: "88", unit: "mg/dL", referenceRange: "70 - 100", status: "Normal", approved: false },
    ];
  }
  if (/^(glucose post prandial|post prandial blood sugar|ppbs)$/i.test(lower)) {
    return [
      { id: "qc-glu-pp", parameter: "Post Prandial Blood Sugar", result: "124", unit: "mg/dL", referenceRange: "70 - 140", status: "Normal", approved: false },
    ];
  }

  // 2. Multi-parameter panel tests
  if (lower.includes("kft") || lower.includes("kidney panel") || lower.includes("renal panel") || lower.includes("renal function test")) {
    return [
      { id: "qc-kft-1", parameter: "Serum Creatinine", result: "0.85", unit: "mg/dL", referenceRange: "0.6 - 1.2", status: "Normal", approved: false },
      { id: "qc-kft-2", parameter: "Blood Urea Nitrogen (BUN)", result: "16.0", unit: "mg/dL", referenceRange: "7 - 20", status: "Normal", approved: false },
      { id: "qc-kft-3", parameter: "Uric Acid", result: "4.8", unit: "mg/dL", referenceRange: "3.5 - 7.2", status: "Normal", approved: false },
      { id: "qc-kft-4", parameter: "eGFR", result: "98", unit: "mL/min/1.73m²", referenceRange: "> 90", status: "Normal", approved: false },
    ];
  }
  if (lower.includes("lft") || lower.includes("liver function test") || lower.includes("liver panel") || lower.includes("hepatic panel")) {
    return [
      { id: "qc-lft-1", parameter: "Bilirubin (Total)", result: "0.8", unit: "mg/dL", referenceRange: "0.2 - 1.2", status: "Normal", approved: false },
      { id: "qc-lft-2", parameter: "Bilirubin (Direct)", result: "0.2", unit: "mg/dL", referenceRange: "0.0 - 0.3", status: "Normal", approved: false },
      { id: "qc-lft-3", parameter: "SGOT / AST", result: "28", unit: "U/L", referenceRange: "10 - 40", status: "Normal", approved: false },
      { id: "qc-lft-4", parameter: "SGPT / ALT", result: "32", unit: "U/L", referenceRange: "7 - 56", status: "Normal", approved: false },
      { id: "qc-lft-5", parameter: "Alkaline Phosphatase (ALP)", result: "78", unit: "U/L", referenceRange: "44 - 147", status: "Normal", approved: false },
      { id: "qc-lft-6", parameter: "Total Protein", result: "7.1", unit: "g/dL", referenceRange: "6.0 - 8.3", status: "Normal", approved: false },
      { id: "qc-lft-7", parameter: "Albumin", result: "4.2", unit: "g/dL", referenceRange: "3.5 - 5.0", status: "Normal", approved: false },
    ];
  }
  if (!lower.includes("phospholipid") && (lower.includes("lipid profile") || lower.includes("lipid panel") || lower === "lipids" || lower.includes("cholesterol panel"))) {
    return [
      { id: "qc-lip-1", parameter: "Total Cholesterol", result: "185", unit: "mg/dL", referenceRange: "< 200", status: "Normal", approved: false },
      { id: "qc-lip-2", parameter: "Triglycerides", result: "140", unit: "mg/dL", referenceRange: "< 150", status: "Normal", approved: false },
      { id: "qc-lip-3", parameter: "HDL Cholesterol", result: "48", unit: "mg/dL", referenceRange: "> 40", status: "Normal", approved: false },
      { id: "qc-lip-4", parameter: "LDL Cholesterol", result: "109", unit: "mg/dL", referenceRange: "< 100", status: "Normal", approved: false },
      { id: "qc-lip-5", parameter: "VLDL", result: "28", unit: "mg/dL", referenceRange: "< 30", status: "Normal", approved: false },
    ];
  }
  if (lower.includes("thyroid panel") || lower.includes("thyroid profile") || lower.includes("tft") || lower.includes("thyroid function")) {
    return [
      { id: "qc-th-1", parameter: "Total T3", result: "1.2", unit: "ng/mL", referenceRange: "0.8 - 2.0", status: "Normal", approved: false },
      { id: "qc-th-2", parameter: "Total T4", result: "8.5", unit: "µg/dL", referenceRange: "5.1 - 14.1", status: "Normal", approved: false },
      { id: "qc-th-3", parameter: "TSH (Thyroid Stimulating)", result: "2.85", unit: "µIU/mL", referenceRange: "0.4 - 4.2", status: "Normal", approved: false },
    ];
  }
  if (!lower.includes("urine") && (lower.includes("electrolyte complete") || lower.includes("electrolytes complete") || lower.includes("complete electrolytes"))) {
    return [
      { id: "qc-el-1", parameter: "Sodium (Na+)", result: "139", unit: "mmol/L", referenceRange: "135 - 145", status: "Normal", approved: false },
      { id: "qc-el-2", parameter: "Potassium (K+)", result: "4.2", unit: "mmol/L", referenceRange: "3.5 - 5.1", status: "Normal", approved: false },
      { id: "qc-el-3", parameter: "Chloride (Cl-)", result: "101", unit: "mmol/L", referenceRange: "98 - 107", status: "Normal", approved: false },
      { id: "qc-el-4", parameter: "Calcium (Ca2+)", result: "9.4", unit: "mg/dL", referenceRange: "8.5 - 10.5", status: "Normal", approved: false },
      { id: "qc-el-5", parameter: "Bicarbonate (HCO3)", result: "25", unit: "mmol/L", referenceRange: "22 - 29", status: "Normal", approved: false },
      { id: "qc-el-6", parameter: "Magnesium (Mg)", result: "2.1", unit: "mg/dL", referenceRange: "1.7 - 2.4", status: "Normal", approved: false },
      { id: "qc-el-7", parameter: "Phosphorus (PO4)", result: "3.4", unit: "mg/dL", referenceRange: "2.5 - 4.5", status: "Normal", approved: false },
    ];
  }
  if (!lower.includes("urine") && (lower.includes("electrolyte") || lower.includes("lytes"))) {
    return [
      { id: "qc-el-1", parameter: "Sodium (Na+)", result: "139", unit: "mmol/L", referenceRange: "135 - 145", status: "Normal", approved: false },
      { id: "qc-el-2", parameter: "Potassium (K+)", result: "4.2", unit: "mmol/L", referenceRange: "3.5 - 5.1", status: "Normal", approved: false },
      { id: "qc-el-3", parameter: "Chloride (Cl-)", result: "101", unit: "mmol/L", referenceRange: "98 - 107", status: "Normal", approved: false },
      { id: "qc-el-4", parameter: "Calcium (Ca2+)", result: "9.4", unit: "mg/dL", referenceRange: "8.5 - 10.5", status: "Normal", approved: false },
    ];
  }
  if (lower.includes("hba1c") || lower.includes("glycated")) {
    return [
      { id: "qc-hba1c-1", parameter: "HbA1c Glycated Hemoglobin", result: "5.7", unit: "%", referenceRange: "< 5.7", status: "Normal", approved: false },
      { id: "qc-hba1c-2", parameter: "Estimated Average Glucose (eAG)", result: "117", unit: "mg/dL", referenceRange: "70 - 126", status: "Normal", approved: false },
    ];
  }
  if (lower.includes("cbc") || lower.includes("complete blood count") || lower.includes("hemogram") || lower.includes("full blood count")) {
    return DEFAULT_QC_PARAMETERS;
  }

  // 3. Fallback for any other single test: return single parameter with the test's own name
  return [
    {
      id: `qc-${Math.random().toString(36).substring(2, 7)}`,
      parameter: testName || "Result",
      result: "Normal",
      unit: "-",
      referenceRange: "Normal / Negative",
      status: "Normal",
      approved: false,
    },
  ];
}

export function convertTestParamsToQCParams(params: any[]): QualityCheckParameter[] {
  if (!Array.isArray(params) || params.length === 0) return DEFAULT_QC_PARAMETERS;
  return params.map((p, idx) => {
    let status: "Normal" | "Abnormal" | "Critical" = "Normal";
    const rawFlag = (p.abnormalFlag || p.status || "").toLowerCase();
    if (rawFlag.includes("crit") || rawFlag === "critical") {
      status = "Critical";
    } else if (rawFlag.includes("high") || rawFlag.includes("low") || rawFlag.includes("abnorm") || rawFlag.includes("flag")) {
      status = "Abnormal";
    }
    const paramName = p.parameter || `Parameter ${idx + 1}`;
    const resolvedUnit = (
      p.unit ||
      p.units ||
      p.unit_of_measure ||
      resolveStandardParameterUnit(paramName) ||
      ""
    ).trim();

    let resolvedRange = (
      p.referenceRange ||
      p.reference_range ||
      p.ref_range ||
      p.refRange ||
      ""
    ).trim();

    if (!resolvedRange || resolvedRange === "—" || resolvedRange === "-" || resolvedRange.toLowerCase() === "normal") {
      resolvedRange = resolveStandardParameterRefRange(paramName);
    }

    return {
      id: p.id || `qc-${idx + 1}`,
      parameter: paramName,
      result: p.result !== undefined && p.result !== null ? String(p.result) : "0.0",
      unit: resolvedUnit,
      referenceRange: resolvedRange || "Normal",
      status,
      // NOT approved by default. Only approved if someone previously approved and saved it.
      approved: p.approved === true || p.result_status === "Approved",
    };
  });
}


function calculateAge(dob: string): number {
  const birth = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return Math.max(0, age);
}

function formatReportDate(dateVal?: string | Date | null): string {
  if (!dateVal) return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return String(dateVal);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function getDisplayBarcode(r?: {
  barcode?: string;
  sampleId?: string;
  id?: string;
  requestId?: string;
} | null): string {
  if (!r) return "-";
  if (
    r.barcode &&
    r.barcode.startsWith("BC") &&
    !r.barcode.startsWith("BC-s") &&
    !r.barcode.startsWith("BC-SMP") &&
    !r.barcode.startsWith("BC-item")
  ) {
    return r.barcode;
  }

  if (typeof window !== "undefined") {
    const rawId = (r.id || "").replace(/^(rep-|item-)/, "");
    if (rawId) {
      const storedItem = localStorage.getItem(`generated_barcode_item_${rawId}`);
      if (storedItem && storedItem.startsWith("BC")) return storedItem;
      const storedTesting = localStorage.getItem(`testing_sample_barcode_${rawId}`);
      if (storedTesting && storedTesting.startsWith("BC")) return storedTesting;
    }
    if (r.sampleId) {
      const storedSmpBc = localStorage.getItem(`testing_sample_barcode_${r.sampleId}`);
      if (storedSmpBc && storedSmpBc.startsWith("BC")) return storedSmpBc;
    }
  }

  const rawId = (r.id || "").replace(/^(rep-|item-)/, "");
  const matchInitial = INITIAL_TESTING_SAMPLES.find(
    (its) =>
      its.id === r.id ||
      its.id === rawId ||
      (r.sampleId && its.sampleId === r.sampleId) ||
      (r.barcode && its.barcode === r.barcode)
  );
  if (matchInitial?.barcode) return matchInitial.barcode;

  const sampleNumMatch = (r.sampleId || r.id || r.requestId || "").match(/SMP-?0*(\d+)/i);
  if (sampleNumMatch) {
    const num = parseInt(sampleNumMatch[1], 10);
    return `BC240520${String(num).padStart(4, "0")}`;
  }

  if (r.barcode && r.barcode.startsWith("BC-")) {
    const cleanNum = r.barcode.replace(/\D/g, "");
    if (cleanNum) {
      return `BC240520${cleanNum.slice(-4).padStart(4, "0")}`;
    }
  }

  if (
    r.barcode &&
    !r.barcode.startsWith("SMP-") &&
    !r.barcode.startsWith("RPT-") &&
    !r.barcode.startsWith("TRF-") &&
    !r.barcode.startsWith("REQ")
  ) {
    return r.barcode;
  }

  const digits = (r.id || r.sampleId || r.requestId || "1").replace(/\D/g, "").slice(-4) || "0001";
  return `BC240520${digits.padStart(4, "0")}`;
}

export default function ReportGeneration() {
  const navigate = useNavigate();
  const currentUser = getUser();
  const displayName = currentUser?.username || "Labtech";
  const displayRole =
    currentUser?.role_type === "LAB_TECHNICIAN"
      ? "Lab Technician"
      : currentUser?.role_type || "Lab Technician";

  const normalizedUserRole = (currentUser?.role_type || "").toUpperCase();
  const isLabTech = normalizedUserRole === "LAB_TECHNICIAN";
  const isDoctorOrAdmin = !isLabTech && (!currentUser || [
    "DOCTOR",
    "HEAD_ADMIN",
    "SUPER_ADMIN",
    "BRANCH_ADMIN",
    "ADMIN",
  ].includes(normalizedUserRole));

  const canApproveReport = useCallback(
    (report?: ReportItem | null): boolean => {
      if (!report) return false;
      if (report.pendingTests && report.pendingTests.length > 0) return false;
      if (isDoctorOrAdmin) return true;
      if (isLabTech && report.isWalkIn) return true;
      return false;
    },
    [isDoctorOrAdmin, isLabTech],
  );

  const handleLogout = () => {
    remove();
    navigate("/", { replace: true });
  };

  const [activeNav, setActiveNav] = useState("Report Generation");
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "GENERATED" | "REVIEWED" | "UNDER_REVIEW" | "DRAFT" | "CRITICAL"
  >("ALL");
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const dbItemsRef = useRef<LabOrderItemRecord[]>([]);
  const dbOrdersRef = useRef<LabOrderRecord[]>([]);

  // Real backend and completed testing samples data fetch
  const fetchRealData = useCallback(async () => {
    try {
      setIsLoading(true);
      setFetchError(null);

      const [ordersRes, itemsRes, patientsRes, reportsRes] = await Promise.all([
        labOrderApi.getAll().catch(() => ({ data: { data: [] } })),
        labOrderItemApi.getAll().catch(() => ({ data: { data: [] } })),
        patientApi.getAll({ limit: 100 }).catch(() => ({ data: { data: { patients: [] } } })),
        labReportApi.getAll().catch(() => ({ data: { data: [] } })),
      ]);

      const orders: LabOrderRecord[] = ordersRes?.data?.data || [];
      const items: LabOrderItemRecord[] = itemsRes?.data?.data || [];
      const patients: PatientRecord[] = patientsRes?.data?.data?.patients || [];
      const dbReports: LabReportRecord[] = reportsRes?.data?.data || [];

      dbItemsRef.current = items;
      dbOrdersRef.current = orders;

      const patientMap = new Map<string, PatientRecord>();
      patients.forEach((p) => {
        if (p.patient_id) patientMap.set(p.patient_id, p);
      });

      const orderMap = new Map<string, LabOrderRecord>();
      orders.forEach((o) => {
        if (o.lab_order_id) orderMap.set(o.lab_order_id, o);
      });

      const itemMap = new Map<string, LabOrderItemRecord>();
      const itemByBarcodeMap = new Map<string, LabOrderItemRecord>();
      const itemBySampleIdMap = new Map<string, LabOrderItemRecord>();
      items.forEach((item) => {
        if (item.lab_order_item_id) itemMap.set(item.lab_order_item_id, item);
        if (item.barcode) itemByBarcodeMap.set(item.barcode, item);
        if (item.sample_collection && Array.isArray(item.sample_collection)) {
          item.sample_collection.forEach((sc) => {
            if (sc.barcode) itemByBarcodeMap.set(sc.barcode, item);
            if (sc.sample_collection_id) itemBySampleIdMap.set(sc.sample_collection_id, item);
          });
        }
        const match = item.remarks?.match(/Barcode:\s*([A-Za-z0-9_-]+)/i) || item.remarks?.match(/(BC\d+)/i);
        if (match) itemByBarcodeMap.set(match[1], item);
      });

      const existingReportIds = new Set<string>();
      const existingSampleIds = new Set<string>();
      const existingBarcodes = new Set<string>();
      const existingReportOrderIds = new Set(dbReports.map((r) => r.lab_order_id));
      const existingReportItemIds = new Set<string>();
      const mappedList: ReportItem[] = [];

      // 1. Map existing lab_report records from database
      dbReports.forEach((rep) => {
        existingReportIds.add(rep.lab_report_id);
        if (rep.report_number) existingReportIds.add(rep.report_number);

        const order = orderMap.get(rep.lab_order_id) || rep.lab_order;
        const isWalkIn =
          !(order as any)?.appointment_id &&
          (/walk-?in/i.test((order as any)?.clinical_notes || "") ||
            (order as any)?.clinical_notes === "Walk-in laboratory registration");
        const bioData = (order?.patient_history as any)?.patient_bio_data || (rep.lab_order?.patient_history as any)?.patient_bio_data;
        const patientId = bioData?.patient_id || order?.patient_history?.patient_id || order?.patient_history_id || "PAT-001";
        const patient = patientMap.get(patientId);

        const patientName = patient
          ? [patient.patient_first_name, patient.patient_middle_name, patient.patient_last_name].filter(Boolean).join(" ")
          : `Patient ${patientId}`;
        const age = patient?.patient_age || (patient?.patient_dob ? calculateAge(patient.patient_dob) : 34);
        const gender = bioData?.patient_gender || patient?.patient_gender || "Female";
        const patientAgeGender = `${gender} | ${age} Years`;

        const doctorName = order?.employees
          ? `Dr. ${order.employees.first_name} ${order.employees.last_name || ""}`.trim()
          : "Dr. Sarah Johnson";
        const doctorEmail = (order?.employees as any)?.email || "doctor@hospital.com";

        const allOrderItems = order?.lab_order_item || rep.lab_order?.lab_order_item || [];
        const orderItem = allOrderItems[0] || rep.lab_order?.lab_order_item?.[0] || order?.lab_order_item?.[0];
        const testNames = allOrderItems.map((it: any) => it.lab_test_master?.test_name).filter(Boolean);
        const testPanel = testNames.length > 0 ? testNames.join(", ") : (orderItem?.lab_test_master?.test_name || "Diagnostic Panel");
        const sampleType = orderItem?.lab_test_master?.sample_type || orderItem?.specimen_type || "Whole Blood (EDTA)";

        let parsedMeta: any = null;
        if (rep.report_comment) {
          if (typeof rep.report_comment === "object") {
            parsedMeta = rep.report_comment;
          } else if (typeof rep.report_comment === "string") {
            try {
              parsedMeta = JSON.parse(rep.report_comment);
            } catch {
              // plain text
            }
          }
        }
        const commentString = typeof rep.report_comment === "string" ? rep.report_comment : "";

        const rawStatus = (rep.report_status || "GENERATED").toUpperCase();
        let status: "GENERATED" | "UNDER_REVIEW" | "DRAFT" | "CRITICAL" = "GENERATED";
        if (rawStatus === "CRITICAL") status = "CRITICAL";
        else if (rawStatus === "UNDER_REVIEW" || rawStatus === "UNDER REVIEW") status = "UNDER_REVIEW";
        else if (rawStatus === "DRAFT") status = "DRAFT";
        else status = "GENERATED";

        const allBarcodes = allOrderItems.map((it: any) => it.sample_collection?.[0]?.barcode || it.barcode || (it.remarks?.match(/Barcode:\s*([A-Za-z0-9_-]+)/i)?.[1])).filter(Boolean);
        const sampleBarcode =
          allBarcodes.length > 0
            ? allBarcodes.join(", ")
            : orderItem?.sample_collection?.[0]?.barcode ||
              orderItem?.barcode ||
              (orderItem?.remarks?.match(/Barcode:\s*([A-Za-z0-9_-]+)/i)?.[1]) ||
              getDisplayBarcode({
                id: rep.lab_report_id,
                sampleId: orderItem?.sample_collection?.[0]?.sample_collection_id,
                requestId: rep.lab_order_id,
              });

        existingSampleIds.add(sampleBarcode);
        allBarcodes.forEach((b: string) => {
          existingBarcodes.add(b);
          existingSampleIds.add(b);
        });
        if (rep.lab_order_id) existingReportOrderIds.add(rep.lab_order_id);
        allOrderItems.forEach((it: any) => {
          if (it.lab_order_item_id) {
            existingReportIds.add(it.lab_order_item_id);
            existingReportItemIds.add(it.lab_order_item_id);
          }
        });

        const rawTargetDate = (orderItem as any)?.target_date || (order as any)?.target_date;
        const targetDateFormatted = rawTargetDate ? formatTargetDate(rawTargetDate) : undefined;
        const targetDateIso = rawTargetDate ? (normalizeToIsoDate(rawTargetDate) || undefined) : undefined;

        mappedList.push({
          id: rep.lab_report_id,
          reportId: rep.report_number || `RPT-${rep.lab_report_id.slice(-6)}`,
          requestId: rep.lab_order_id,
          labOrderId: rep.lab_order_id,
          labOrderItemId: orderItem?.lab_order_item_id,
          labOrderItemIds: allOrderItems.map((it: any) => it.lab_order_item_id),
          testNames,
          isCombined: allOrderItems.length > 1,
          barcode: sampleBarcode,
          sampleId: sampleBarcode,
          patientId,
          patientPid: patient?.patient_id || patientId,
          patientName,
          patientAgeGender,
          patientEmail: patient?.patient_email || "",
          doctorName,
          doctorEmail,
          testPanel,
          generatedDate: formatReportDate(rep.generated_datetime || rep.created_at),
          completedDate: formatReportDate(rep.approved_datetime || rep.generated_datetime),
          completedBy: rep.employees ? `Dr. ${rep.employees.first_name} ${rep.employees.last_name || ""}`.trim() : "Pathology Lab",
          sampleType,
          status,
          findingsSummary: parsedMeta?.text || commentString || "Diagnostic results verified within reference ranges.",
          parameters: (() => {
            if (parsedMeta?.parameters && Array.isArray(parsedMeta.parameters) && parsedMeta.parameters.length > 0) {
              return parsedMeta.parameters.map((p: any, pIdx: number) => {
                const paramName = p.parameter || `Parameter ${pIdx + 1}`;
                const resolvedUnit = (
                  p.unit ||
                  p.units ||
                  p.unit_of_measure ||
                  resolveStandardParameterUnit(paramName, p.testName || testPanel) ||
                  ""
                ).trim();

                let resolvedRange = (
                  p.referenceRange ||
                  p.reference_range ||
                  p.ref_range ||
                  p.refRange ||
                  ""
                ).trim();

                if (!resolvedRange || resolvedRange === "—" || resolvedRange === "-" || resolvedRange.toLowerCase() === "normal") {
                  resolvedRange = resolveStandardParameterRefRange(paramName, patientAgeGender, p.testName || testPanel);
                } else {
                  resolvedRange = formatGenderReferenceRange(resolvedRange, patientAgeGender, resolvedUnit);
                }

                return {
                  ...p,
                  parameter: paramName,
                  result: p.result !== undefined && p.result !== null ? String(p.result) : "—",
                  unit: resolvedUnit,
                  referenceRange: resolvedRange || "Normal",
                  testName: p.testName || (allOrderItems.length === 1 ? testNames[0] : undefined),
                };
              });
            }

            const collectedFromDb: QualityCheckParameter[] = [];
            allOrderItems.forEach((oi: any) => {
              const oiTestName = oi.lab_test_master?.test_name || "Diagnostic Test";
              if (oi.lab_result && Array.isArray(oi.lab_result) && oi.lab_result.length > 0) {
                oi.lab_result.forEach((r: any) => {
                  let qcStatus: "Normal" | "Abnormal" | "Critical" = "Normal";
                  const flag = (r.abnormal_flag || "").toUpperCase();
                  if (flag === "CRITICAL") qcStatus = "Critical";
                  else if (flag === "HIGH" || flag === "LOW" || flag === "ABNORMAL") qcStatus = "Abnormal";

                  const matchedMasterParam = oi.lab_test_master?.lab_test_parameter?.find(
                    (paramDef: any) =>
                      (r.lab_test_parameter_id && paramDef.lab_test_parameter_id === r.lab_test_parameter_id) ||
                      (paramDef.parameter_name && paramDef.parameter_name.toLowerCase().trim() === r.parameter_name.toLowerCase().trim())
                  );

                  const resolvedUnit = (
                    r.lab_test_parameter?.unit ||
                    matchedMasterParam?.unit ||
                    oi.lab_test_master?.unit ||
                    resolveStandardParameterUnit(r.parameter_name, oiTestName) ||
                    ""
                  ).trim();

                  let rawRefRange =
                    r.lab_test_parameter?.ref_range_text ||
                    (r.lab_test_parameter?.ref_range_low != null && r.lab_test_parameter?.ref_range_high != null
                      ? `${r.lab_test_parameter.ref_range_low} - ${r.lab_test_parameter.ref_range_high}`
                      : null) ||
                    matchedMasterParam?.ref_range_text ||
                    (matchedMasterParam?.ref_range_low != null && matchedMasterParam?.ref_range_high != null
                      ? `${matchedMasterParam.ref_range_low} - ${matchedMasterParam.ref_range_high}`
                      : null) ||
                    oi.lab_test_master?.reference_range ||
                    "";

                  if (!rawRefRange || rawRefRange === "—" || rawRefRange === "-" || rawRefRange.toLowerCase() === "normal") {
                    rawRefRange = resolveStandardParameterRefRange(r.parameter_name, gender, oiTestName);
                  } else {
                    rawRefRange = formatGenderReferenceRange(rawRefRange, gender, resolvedUnit);
                  }

                  if (qcStatus === "Normal" && r.result_value) {
                    const evalFlag = evaluateAbnormalFlag(r.result_value, {
                      referenceRange: rawRefRange !== "—" ? rawRefRange : undefined,
                      unit: resolvedUnit,
                    });
                    if (evalFlag === "CRITICAL") qcStatus = "Critical";
                    else if (evalFlag === "HIGH" || evalFlag === "LOW") qcStatus = "Abnormal";
                  }

                  collectedFromDb.push({
                    id: r.lab_result_id || `res_${Math.random()}`,
                    parameter: r.parameter_name,
                    result: r.result_value || "—",
                    approved: true,
                    unit: resolvedUnit,
                    referenceRange: rawRefRange || "Normal",
                    status: qcStatus,
                    testName: oiTestName,
                  });
                });
              }
            });
            if (collectedFromDb.length > 0) return collectedFromDb;
            return getDefaultQCParametersForPanel(testPanel);
          })(),
          overallDecision: parsedMeta?.overallDecision || "Approved",
          reviewComments: parsedMeta?.text || commentString || "",
          clinicalCorrelation: parsedMeta?.clinicalCorrelation || "Correlate clinically with physical examination and history.",
          approvalRemarks: commentString || parsedMeta?.text || "Parameters approved.",
          approverName: rep.employees ? `Dr. ${rep.employees.first_name} ${rep.employees.last_name || ""}`.trim() : "Dr. Sarah Johnson",
          approverRole: rep.employees?.designation || "Senior Pathologist",
          approvalDate: formatReportDate(rep.approved_datetime),
          signatureUrl: rep.digital_signature || "certified-default",
          reportFile:
            rep.report_file ||
            (typeof window !== "undefined"
              ? localStorage.getItem(`report_pdf_${rep.lab_report_id}`) ||
                (rep.report_number ? localStorage.getItem(`report_pdf_${rep.report_number}`) : null)
              : null) ||
            null,
          persisted: Boolean(rep.lab_report_id && rep.report_file),
          portalDeliveredOn: rep.delivered_datetime ? formatReportDate(rep.delivered_datetime) : undefined,
          targetDate: targetDateFormatted,
          targetDateIso,
          isWalkIn,
        });
      });

      // 2. Map verified or completed lab items from backend grouped by lab_order_id
      const orderItemsGrouped = new Map<string, LabOrderItemRecord[]>();
      items.forEach((item) => {
        const orderId = item.lab_order_id || `order_item_${item.lab_order_item_id}`;
        if (!orderItemsGrouped.has(orderId)) {
          orderItemsGrouped.set(orderId, []);
        }
        orderItemsGrouped.get(orderId)!.push(item);
      });

      orderItemsGrouped.forEach((orderItems, orderId) => {
        // If this order already has a report, skip to prevent duplicates
        if (existingReportOrderIds.has(orderId)) return;
        if (orderItems.some((it) => existingReportIds.has(it.lab_order_item_id) || existingReportItemIds.has(it.lab_order_item_id))) return;

        // Determine which items in this order are completed vs pending
        const isItemCompleted = (item: LabOrderItemRecord) => {
          const rawItemStatus = (item.item_status || "").toUpperCase();
          const storedItemStatus = typeof window !== "undefined"
            ? localStorage.getItem(`testing_sample_status_${item.lab_order_item_id}`) ||
              localStorage.getItem(`testing_sample_status_item-${item.lab_order_item_id}`)
            : null;
          return rawItemStatus === "COMPLETED" || rawItemStatus === "REPORT GENERATED" || storedItemStatus === "COMPLETED";
        };

        const completedItems = orderItems.filter(isItemCompleted);
        const pendingItems = orderItems.filter((it) => !isItemCompleted(it));

        // If NO items in this order have completed testing, skip
        if (completedItems.length === 0) return;

        const primaryItem = completedItems[0] || orderItems[0];
        const parentOrder = orderMap.get(orderId) || primaryItem.lab_order;
        const isWalkIn =
          !parentOrder?.appointment_id &&
          (/walk-?in/i.test(parentOrder?.clinical_notes || "") ||
            parentOrder?.clinical_notes === "Walk-in laboratory registration");
        const orderBioData = (parentOrder?.patient_history as any)?.patient_bio_data || (primaryItem.lab_order?.patient_history as any)?.patient_bio_data;
        const patientId = orderBioData?.patient_id || parentOrder?.patient_history?.patient_id || parentOrder?.patient_history_id || `PAT001`;
        const patient = patientMap.get(patientId);

        const patientName = patient
          ? [patient.patient_first_name, patient.patient_middle_name, patient.patient_last_name].filter(Boolean).join(" ")
          : `Patient ${patientId}`;
        const age = patient?.patient_age || (patient?.patient_dob ? calculateAge(patient.patient_dob) : 32);
        const gender = orderBioData?.patient_gender || patient?.patient_gender || "Female";
        const patientAgeGender = `${gender} | ${age} Years`;

        const doctor = parentOrder?.employees;
        const doctorName = doctor ? `Dr. ${doctor.first_name} ${doctor.last_name || ""}`.trim() : "Dr. Sarah Johnson";
        const doctorEmail = (doctor as any)?.email || "doctor@hospital.com";

        const allTestNames = orderItems.map((it) => it.lab_test_master?.test_name).filter(Boolean) as string[];
        const testPanel = allTestNames.length > 0 ? allTestNames.join(", ") : (primaryItem.lab_test_master?.test_name || "Diagnostic Test");
        const sampleType = primaryItem.lab_test_master?.sample_type || primaryItem.specimen_type || "Whole Blood (EDTA)";

        const allBarcodes = orderItems
          .map((it) => it.sample_collection?.[0]?.barcode || it.barcode || (it.remarks?.match(/Barcode:\s*([A-Za-z0-9_-]+)/i)?.[1]))
          .filter(Boolean) as string[];
        const sampleBarcode =
          allBarcodes.length > 0
            ? allBarcodes.join(", ")
            : primaryItem.sample_collection?.[0]?.barcode ||
              primaryItem.barcode ||
              getDisplayBarcode({ id: primaryItem.lab_order_item_id, requestId: orderId });

        const pendingTestNames = pendingItems.map((it) => it.lab_test_master?.test_name || "Diagnostic Test");

        // Read approval status from localStorage
        const isApproved = typeof window !== "undefined" && orderItems.every((it) =>
          localStorage.getItem(`report_approved_item-${it.lab_order_item_id}`) === "GENERATED" ||
          localStorage.getItem(`report_approved_${it.lab_order_item_id}`) === "GENERATED"
        );

        // Collect parameters from ALL items in the order
        const allParameters: QualityCheckParameter[] = [];
        let hasCriticalParam = false;

        orderItems.forEach((item) => {
          const oiTestName = item.lab_test_master?.test_name || "Diagnostic Test";
          const rawItemStatus = (item.item_status || "").toUpperCase();

          const storedReviewedParamsStr = typeof window !== "undefined"
            ? localStorage.getItem(`report_params_${item.lab_order_item_id}`) ||
              localStorage.getItem(`report_params_item-${item.lab_order_item_id}`)
            : null;

          const reviewedParamsMap = new Map<string, boolean>();
          if (storedReviewedParamsStr) {
            try {
              const parsed = JSON.parse(storedReviewedParamsStr);
              if (Array.isArray(parsed)) {
                parsed.forEach((p: any) => {
                  if (p.parameter && p.approved != null) {
                    reviewedParamsMap.set(p.parameter.toLowerCase().trim(), Boolean(p.approved));
                  }
                  if (p.id && p.approved != null) {
                    reviewedParamsMap.set(p.id, Boolean(p.approved));
                  }
                });
              }
            } catch {}
          }

          if (item.lab_result && Array.isArray(item.lab_result) && item.lab_result.length > 0) {
            item.lab_result.forEach((r) => {
              let qcStatus: "Normal" | "Abnormal" | "Critical" = "Normal";
              const flag = (r.abnormal_flag || "").toUpperCase();
              if (flag === "CRITICAL" || flag.includes("CRIT")) qcStatus = "Critical";
              else if (flag === "HIGH" || flag === "LOW" || flag === "ABNORMAL") qcStatus = "Abnormal";

              const matchedMasterParam = item.lab_test_master?.lab_test_parameter?.find(
                (p) =>
                  (r.lab_test_parameter_id && p.lab_test_parameter_id === r.lab_test_parameter_id) ||
                  (p.parameter_name && p.parameter_name.toLowerCase().trim() === r.parameter_name.toLowerCase().trim())
              );

              const resolvedUnit = (
                r.lab_test_parameter?.unit ||
                matchedMasterParam?.unit ||
                item.lab_test_master?.unit ||
                resolveStandardParameterUnit(r.parameter_name, oiTestName) ||
                ""
              ).trim();

              let rawRefRange =
                r.lab_test_parameter?.ref_range_text ||
                (r.lab_test_parameter?.ref_range_low != null && r.lab_test_parameter?.ref_range_high != null
                  ? `${r.lab_test_parameter.ref_range_low} - ${r.lab_test_parameter.ref_range_high}`
                  : null) ||
                matchedMasterParam?.ref_range_text ||
                (matchedMasterParam?.ref_range_low != null && matchedMasterParam?.ref_range_high != null
                  ? `${matchedMasterParam.ref_range_low} - ${matchedMasterParam.ref_range_high}`
                  : null) ||
                item.lab_test_master?.reference_range ||
                "";

              if (!rawRefRange || rawRefRange === "—" || rawRefRange === "-" || rawRefRange.toLowerCase() === "normal") {
                rawRefRange = resolveStandardParameterRefRange(r.parameter_name, gender, oiTestName);
              } else {
                rawRefRange = formatGenderReferenceRange(rawRefRange, gender, resolvedUnit);
              }

              const resolvedRefRange = rawRefRange || "Normal";

              if (qcStatus === "Normal" && r.result_value) {
                const evalFlag = evaluateAbnormalFlag(r.result_value, {
                  refRangeLow: r.lab_test_parameter?.ref_range_low != null ? Number(r.lab_test_parameter.ref_range_low) : (matchedMasterParam?.ref_range_low != null ? Number(matchedMasterParam.ref_range_low) : null),
                  refRangeHigh: r.lab_test_parameter?.ref_range_high != null ? Number(r.lab_test_parameter.ref_range_high) : (matchedMasterParam?.ref_range_high != null ? Number(matchedMasterParam.ref_range_high) : null),
                  referenceRange: resolvedRefRange !== "—" ? resolvedRefRange : undefined,
                  unit: resolvedUnit,
                });
                if (evalFlag === "CRITICAL") qcStatus = "Critical";
                else if (evalFlag === "HIGH" || evalFlag === "LOW") qcStatus = "Abnormal";
              }

              if (qcStatus === "Critical") hasCriticalParam = true;

              const isApprovedParam =
                isApproved ||
                rawItemStatus === "REPORT GENERATED" ||
                r.result_status === "Approved" ||
                reviewedParamsMap.get(r.parameter_name.toLowerCase().trim()) === true ||
                (r.lab_result_id && reviewedParamsMap.get(r.lab_result_id) === true);

              allParameters.push({
                id: r.lab_result_id || `res_${Math.random()}`,
                parameter: r.parameter_name,
                result: r.result_value || "—",
                approved: Boolean(isApprovedParam),
                observedValue: r.result_value || "—",
                unit: resolvedUnit,
                referenceRange: resolvedRefRange,
                status: qcStatus,
                testName: oiTestName,
              });
            });
          } else {
            const storedParamsStr = typeof window !== "undefined"
              ? localStorage.getItem(`testing_sample_params_${item.lab_order_item_id}`) ||
                localStorage.getItem(`testing_sample_params_item-${item.lab_order_item_id}`) ||
                localStorage.getItem(`testing_sample_params_smp-${item.lab_order_item_id}`)
              : null;
            let fallbackParams = getDefaultQCParametersForPanel(oiTestName);
            if (storedParamsStr) {
              try {
                fallbackParams = convertTestParamsToQCParams(JSON.parse(storedParamsStr));
              } catch {}
            }
            fallbackParams.forEach((p) => {
              if (p.status === "Critical") hasCriticalParam = true;
              allParameters.push({
                ...p,
                testName: oiTestName,
                approved:
                  isApproved ||
                  rawItemStatus === "REPORT GENERATED" ||
                  reviewedParamsMap.get(p.parameter.toLowerCase().trim()) === true ||
                  Boolean(p.approved),
              });
            });
          }
        });

        // Determine overall review status
        const storedReviewStatus = typeof window !== "undefined"
          ? localStorage.getItem(`report_status_${primaryItem.lab_order_item_id}`) ||
            localStorage.getItem(`report_status_item-${primaryItem.lab_order_item_id}`) ||
            localStorage.getItem(`report_status_${orderId}`)
          : null;

        const isOrderFullyReportGenerated = orderItems.every((it) => (it.item_status || "").toUpperCase() === "REPORT GENERATED");

        const status: "GENERATED" | "REVIEWED" | "UNDER_REVIEW" | "CRITICAL" =
          isApproved || isOrderFullyReportGenerated
            ? "GENERATED"
            : pendingItems.length > 0
            ? "UNDER_REVIEW"
            : storedReviewStatus === "REVIEWED"
            ? "REVIEWED"
            : hasCriticalParam || storedReviewStatus === "CRITICAL"
            ? "CRITICAL"
            : "UNDER_REVIEW";

        const findingsSummary =
          pendingItems.length > 0
            ? `Waiting for: ${pendingTestNames.join(", ")} (${completedItems.length}/${orderItems.length} tests completed)`
            : allParameters.filter((p) => p.result && p.result !== "—").length > 0
            ? allParameters
                .filter((p) => p.result && p.result !== "—")
                .slice(0, 4)
                .map((p) => `${p.parameter.split(" ")[0]}: ${p.result}`)
                .join(", ")
            : "Testing completed for all order tests. Queued for Pathologist review.";

        existingReportOrderIds.add(orderId);
        orderItems.forEach((it) => {
          existingReportIds.add(it.lab_order_item_id);
          existingReportItemIds.add(it.lab_order_item_id);
          existingReportIds.add(`item-${it.lab_order_item_id}`);
          const bc = it.sample_collection?.[0]?.barcode || it.barcode;
          if (bc) {
            existingBarcodes.add(bc);
            existingSampleIds.add(bc);
          }
        });

        const rawTargetDate = primaryItem.target_date || (parentOrder as any)?.target_date;
        const targetDateFormatted = rawTargetDate ? formatTargetDate(rawTargetDate) : undefined;
        const targetDateIso = rawTargetDate ? (normalizeToIsoDate(rawTargetDate) || undefined) : undefined;

        mappedList.push({
          id: `item-${primaryItem.lab_order_item_id}`,
          reportId: `RPT-PENDING-${orderId.slice(-6)}`,
          requestId: orderId,
          labOrderId: orderId,
          labOrderItemId: primaryItem.lab_order_item_id,
          labOrderItemIds: orderItems.map((it) => it.lab_order_item_id),
          testNames: allTestNames,
          pendingTests: pendingTestNames.length > 0 ? pendingTestNames : undefined,
          isCombined: orderItems.length > 1,
          barcode: sampleBarcode,
          sampleId: sampleBarcode,
          patientId,
          patientPid: patient?.patient_id || patientId,
          patientName,
          patientAgeGender,
          patientEmail: patient?.patient_email || `${patientName.toLowerCase().replace(/\s+/g, ".")}@email.com`,
          doctorName,
          doctorEmail,
          testPanel,
          generatedDate: formatReportDate(primaryItem.created_at || parentOrder?.order_datetime),
          completedDate: completedItems.length === orderItems.length ? formatReportDate(primaryItem.updated_at || new Date()) : "Pending",
          completedBy: primaryItem.sample_collection?.[0]?.collected_by || "Lab Technician",
          sampleType,
          status,
          findingsSummary,
          parameters: allParameters,
          overallDecision: isApproved ? "Approved" : "Pending",
          reviewComments: "",
          clinicalCorrelation: `Diagnostic test for ${testPanel}. Correlate with clinical diagnosis.`,
          approvalRemarks: isApproved ? "Report approved and certified." : "",
          approverName: "Dr. Sarah Johnson",
          approverRole: "Senior Pathologist",
          signatureUrl: "certified-default",
          reportFile:
            typeof window !== "undefined"
              ? localStorage.getItem(`report_pdf_${orderId}`) ||
                localStorage.getItem(`report_pdf_${primaryItem.lab_order_item_id}`) ||
                localStorage.getItem(`report_pdf_item-${primaryItem.lab_order_item_id}`)
              : null,
          targetDate: targetDateFormatted,
          targetDateIso,
          isWalkIn,
        });
      });

      // 3. Map all completed testing samples from Testing Samples lifecycle
      const completedRegistry: any[] = typeof window !== "undefined"
        ? JSON.parse(localStorage.getItem("completed_testing_samples") || "[]")
        : [];

      // Check INITIAL_TESTING_SAMPLES for completed samples (like s3 - Priya KFT, or newly completed ones)
      const initialTestingCompleted = INITIAL_TESTING_SAMPLES.filter((s) => {
        const storedStatus = typeof window !== "undefined"
          ? localStorage.getItem(`testing_sample_status_${s.id}`)
          : null;
        return storedStatus === "COMPLETED";
      });

      // Check verified_samples_cache
      const verifiedCache: any[] = typeof window !== "undefined"
        ? JSON.parse(localStorage.getItem("verified_samples_cache") || "[]")
        : [];
      const cacheCompleted = verifiedCache.filter((c) => {
        const storedStatus = typeof window !== "undefined"
          ? localStorage.getItem(`testing_sample_status_${c.id}`)
          : null;
        return storedStatus === "COMPLETED" || c.status === "COMPLETED";
      });

      // Merge all completed testing samples
      const allCompletedSamples: any[] = [
        ...completedRegistry,
        ...initialTestingCompleted,
        ...cacheCompleted,
      ];

      // Also scan localStorage for any testing_sample_status_* === "COMPLETED"
      if (typeof window !== "undefined") {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith("testing_sample_status_")) {
            if (localStorage.getItem(key) === "COMPLETED") {
              const id = key.replace("testing_sample_status_", "");
              if (!allCompletedSamples.some((s) => s.id === id)) {
                const storedResult = localStorage.getItem(`testing_sample_result_${id}`);
                const storedComments = localStorage.getItem(`testing_sample_comments_${id}`);
                const storedParams = localStorage.getItem(`testing_sample_params_${id}`);
                allCompletedSamples.push({
                  id,
                  sampleId: id.startsWith("SMP-") ? id : `SMP-${id}`,
                  barcode: `BC-${id}`,
                  patientId: "PID123456",
                  patientName: "Patient " + id,
                  testName: "Diagnostic Panel",
                  sampleType: "Whole Blood",
                  status: "COMPLETED",
                  testResult: storedResult,
                  comments: storedComments,
                  parameters: storedParams ? JSON.parse(storedParams) : undefined,
                });
              }
            }
          }
        }
      }

      // Add each completed testing sample to mappedList if not already present
      allCompletedSamples.forEach((s) => {
        const sampleId = s.sampleId || s.id;
        const barcode = s.barcode || "";
        const rawId = String(s.id || "").replace(/^rep-/, "").replace(/^item-/, "");

        // Match against real database item & order
        const matchedItem =
          itemMap.get(rawId) ||
          itemMap.get(s.id) ||
          (barcode ? itemByBarcodeMap.get(barcode) : null) ||
          (sampleId ? itemBySampleIdMap.get(sampleId) : null);

        const realOrderId = s.labOrderId || matchedItem?.lab_order_id;
        const realOrderItemId = s.labOrderItemId || matchedItem?.lab_order_item_id || (rawId.startsWith("LOI") ? rawId : undefined);
        const matchedOrder = realOrderId ? orderMap.get(realOrderId) : null;
        const isWalkIn = matchedOrder
          ? (!matchedOrder.appointment_id && (/walk-?in/i.test(matchedOrder.clinical_notes || "") || matchedOrder.clinical_notes === "Walk-in laboratory registration"))
          : false;

        // Check if this sample is already in mappedList or has an existing report
        const alreadyExists = mappedList.some(
          (m) =>
            (realOrderId && (m.labOrderId === realOrderId || m.requestId === realOrderId)) ||
            (realOrderItemId && (m.labOrderItemId === realOrderItemId || m.id === `item-${realOrderItemId}` || m.id === realOrderItemId)) ||
            (barcode && (m.barcode === barcode || m.requestId === barcode)) ||
            (sampleId && (m.sampleId === sampleId || m.reportId.includes(sampleId))) ||
            m.id === s.id ||
            m.id === `rep-${s.id}` ||
            m.id === `item-${s.id}`
        );

        if (
          alreadyExists ||
          (realOrderId && existingReportOrderIds.has(realOrderId)) ||
          (realOrderItemId && existingReportItemIds.has(realOrderItemId)) ||
          (barcode && existingBarcodes.has(barcode))
        ) {
          return;
        }

        const isApproved = typeof window !== "undefined" && (
          localStorage.getItem(`report_approved_rep-${s.id}`) === "GENERATED" ||
          localStorage.getItem(`report_approved_${s.id}`) === "GENERATED" ||
          localStorage.getItem(`report_approved_rep_RPT-${sampleId}`) === "GENERATED" ||
          localStorage.getItem(`report_approved_smp_${sampleId}`) === "GENERATED"
        );

        const status: "GENERATED" | "UNDER_REVIEW" | "CRITICAL" =
          isApproved
            ? "GENERATED"
            : s.criticalAlert || s.status === "FLAGGED"
              ? "CRITICAL"
              : "UNDER_REVIEW";

        let sampleParams: QualityCheckParameter[] = [];
        if (s.parameters && Array.isArray(s.parameters) && s.parameters.length > 0) {
          sampleParams = convertTestParamsToQCParams(s.parameters);
        } else {
          const storedParamsStr = typeof window !== "undefined"
            ? localStorage.getItem(`testing_sample_params_${s.id}`)
            : null;
          if (storedParamsStr) {
            try {
              sampleParams = convertTestParamsToQCParams(JSON.parse(storedParamsStr));
            } catch {
              sampleParams = getDefaultQCParametersForPanel(s.testName);
            }
          } else {
            sampleParams = getDefaultQCParametersForPanel(s.testName);
          }
        }

        const storedResult = typeof window !== "undefined"
          ? localStorage.getItem(`testing_sample_result_${s.id}`)
          : null;
        const findingsSummary =
          storedResult ||
          s.testResult ||
          s.comments ||
          "Analyzer testing completed successfully. All parameters recorded and queued for Pathologist review.";

        const reportId = `RPT-${sampleId}`;
        const patientName = s.patientName || "Patient";
        const rawTargetDate = s.targetDate || s.target_date;
        const targetDateFormatted = rawTargetDate ? formatTargetDate(rawTargetDate) : undefined;
        const targetDateIso = s.targetDateIso || (rawTargetDate ? (normalizeToIsoDate(rawTargetDate) || undefined) : undefined);

        const resolvedRequestId = realOrderId || (barcode ? barcode : `TRF-${sampleId}`);

        mappedList.push({
          id: realOrderItemId ? `item-${realOrderItemId}` : `rep-${s.id}`,
          reportId,
          requestId: resolvedRequestId,
          labOrderId: realOrderId,
          labOrderItemId: realOrderItemId,
          barcode: barcode || getDisplayBarcode({ id: s.id, sampleId, barcode }),
          sampleId,
          patientId: s.patientId || "P000124",
          patientPid: s.patientPid || s.patientId || "P000124",
          patientName,
          patientAgeGender: s.patientAgeGender || "32 Years / Male",
          patientAvatar: s.patientAvatar || undefined,
          patientEmail: s.patientEmail || `${patientName.toLowerCase().replace(/\s+/g, ".")}@email.com`,
          doctorName: s.doctorName || "Dr. Sarah Johnson",
          doctorEmail: s.doctorEmail || "doctor@hospital.com",
          testPanel: s.testName || "Diagnostic Test",
          generatedDate: formatReportDate(s.receivedDate || new Date()),
          completedDate: s.estimatedCompletion || "Today, 11:30 AM",
          completedBy: s.receivedBy || "Lab Technician",
          sampleType: s.sampleType || "Serum",
          status,
          findingsSummary,
          parameters: sampleParams,
          overallDecision: isApproved ? "Approved" : "Pending",
          reviewComments: s.comments || "",
          clinicalCorrelation: `Analyzer testing completed for ${s.testName}. Correlate clinically.`,
          approvalRemarks: isApproved ? "Report approved and certified." : "Awaiting pathologist sign-off.",
          approverName: "Dr. Sarah Johnson",
          approverRole: "Senior Pathologist",
          signatureUrl: "certified-default",
          reportFile:
            typeof window !== "undefined"
              ? localStorage.getItem(`report_pdf_${s.id}`) ||
                localStorage.getItem(`report_pdf_rep-${s.id}`) ||
                (sampleId ? localStorage.getItem(`report_pdf_${sampleId}`) : null)
              : null,
          targetDate: targetDateFormatted,
          targetDateIso,
          isWalkIn,
        });

        existingSampleIds.add(sampleId);
        if (barcode) existingBarcodes.add(barcode);
        if (realOrderId) existingReportOrderIds.add(realOrderId);
        if (realOrderItemId) existingReportItemIds.add(realOrderItemId);
      });

      // Strict filter: ONLY samples that are tested and completed (or reports already generated) appear in Report Generation
      const completedOnlyReports = mappedList.filter((r) => {
        if (r.status === "GENERATED") return true;
        if (r.status === "DRAFT") return false;
        if (r.pendingTests && r.pendingTests.length > 0) return true;
        if (r.labOrderId && existingReportOrderIds.has(r.labOrderId)) return true;

        const rawId = r.id.replace("rep-", "").replace("item-", "");

        // 0. Check real database item status
        const dbItem = itemMap.get(rawId) || (r.barcode ? itemByBarcodeMap.get(r.barcode) : null);
        if (dbItem && ["COMPLETED", "REPORT GENERATED"].includes((dbItem.item_status || "").toUpperCase())) {
          return true;
        }

        // 1. Check if marked completed in localStorage
        const storedStatus = typeof window !== "undefined"
          ? localStorage.getItem(`testing_sample_status_${rawId}`) ||
            localStorage.getItem(`testing_sample_status_${r.id}`)
          : null;
        if (storedStatus === "COMPLETED") return true;

        // 2. Check completed_testing_samples registry
        if (
          completedRegistry.some(
            (cs: any) =>
              cs.id === rawId ||
              cs.sampleId === r.sampleId ||
              (r.requestId && cs.barcode === r.requestId)
          )
        ) {
          return true;
        }

        // 3. Check INITIAL_TESTING_SAMPLES explicitly marked completed
        const matchInitial = INITIAL_TESTING_SAMPLES.find(
          (ts) =>
            ts.id === rawId ||
            ts.sampleId === r.sampleId ||
            (r.barcode && ts.barcode === r.barcode) ||
            (r.requestId && ts.barcode === r.requestId)
        );
        if (matchInitial) {
          const initialStored = typeof window !== "undefined"
            ? localStorage.getItem(`testing_sample_status_${matchInitial.id}`)
            : null;
          if (initialStored === "COMPLETED") return true;
        }

        return false;
      });

      if (completedOnlyReports.length > 0) {
        completedOnlyReports.sort(compareReportItems);
        setReports(completedOnlyReports);
        setSelectedReport((prev) => {
          if (!prev) return completedOnlyReports[0];
          const found = completedOnlyReports.find((r) => r.id === prev.id);
          return found || completedOnlyReports[0];
        });
      } else {
        setReports([]);
        setSelectedReport(null);
      }
    } catch (err: any) {
      console.error("Error fetching lab reports:", err);
      setFetchError(err.message || "Could not load database records");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRealData();
  }, [fetchRealData]);

  // Workflow View Mode: "table" | "quality-check" | "approve-results" | "delivered-status" | "preview"
  const [viewMode, setViewMode] = useState<
    "table" | "quality-check" | "approve-results" | "delivered-status" | "preview"
  >("table");
  const [returnView, setReturnView] = useState<"table" | "delivered-status">("table");

  const handleOpenPreview = (
    report: ReportItem,
    from: "table" | "delivered-status" = "delivered-status"
  ) => {
    setSelectedReport(report);
    setReturnView(from);
    setViewMode("preview");
  };

  // Selected Report & Data
  const [selectedReport, setSelectedReport] = useState<ReportItem | null>(null);

  // Quality Check State
  const [currentParameters, setCurrentParameters] = useState<
    QualityCheckParameter[]
  >(DEFAULT_QC_PARAMETERS);
  const [overallDecision, setOverallDecision] = useState<
    "Approved" | "Rejected" | "Pending"
  >("Approved");
  const [reviewComments, setReviewComments] = useState("");

  // Approve Results State
  const [clinicalCorrelation, setClinicalCorrelation] = useState("");
  const [approvalRemarks, setApprovalRemarks] = useState("");
  const [approverName, setApproverName] = useState(
    currentUser?.username ? `Dr. ${currentUser.username}` : "Dr. Sarah Johnson"
  );
  const [approverRole, setApproverRole] = useState("Senior Pathologist");
  const [approvalDateTime, setApprovalDateTime] = useState("");
  const [digitalSignature, setDigitalSignature] = useState<string | null>(
    "certified-default",
  );
  const signatureFileInputRef = useRef<HTMLInputElement>(null);

  // Handlers for Quality Check
  const handleOpenQualityCheck = (report: ReportItem) => {
    setSelectedReport(report);
    if (report.parameters && report.parameters.length > 0) {
      setCurrentParameters(report.parameters);
    } else {
      setCurrentParameters(DEFAULT_QC_PARAMETERS.map(p => ({ ...p, approved: false })));
    }
    setOverallDecision(report.overallDecision || "Approved");
    setReviewComments(report.reviewComments || "");
    setViewMode("quality-check");
  };

  const handleToggleParameterApproval = (paramId: string) => {
    setCurrentParameters((prev) =>
      prev.map((p) => (p.id === paramId ? { ...p, approved: !p.approved } : p)),
    );
  };

  const handleApproveAllParameters = () => {
    setCurrentParameters((prev) =>
      prev.map((p) => ({ ...p, approved: true })),
    );
    toast({
      title: "All Parameters Approved",
      description: "Marked all test parameter values as approved.",
    });
  };

  const handleSubmitReview = async (proceedToApproval = false) => {
    if (!selectedReport) return;
    const hasCriticalParam = currentParameters.some((p) => p.status === "Critical");
    const updatedStatus: "REVIEWED" | "CRITICAL" | "UNDER_REVIEW" =
      overallDecision === "Rejected"
        ? "CRITICAL"
        : hasCriticalParam
        ? "CRITICAL"
        : "REVIEWED";

    setReports((prev) =>
      prev.map((r) =>
        r.id === selectedReport.id
          ? {
              ...r,
              status: updatedStatus,
              overallDecision,
              reviewComments,
              parameters: currentParameters,
            }
          : r,
      ),
    );

    setSelectedReport((prev) => (prev ? {
      ...prev,
      status: updatedStatus,
      overallDecision,
      reviewComments,
      parameters: currentParameters,
    } : null));

    const rawId = selectedReport.id.replace("rep-", "").replace("item-", "");

    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`report_status_${selectedReport.id}`, updatedStatus);
        localStorage.setItem(`report_status_${rawId}`, updatedStatus);
        if (selectedReport.sampleId) {
          localStorage.setItem(`report_status_${selectedReport.sampleId}`, updatedStatus);
        }
        if (selectedReport.reportId) {
          localStorage.setItem(`report_status_${selectedReport.reportId}`, updatedStatus);
        }
        // Save the reviewed parameters with their approved states!
        localStorage.setItem(`report_params_${selectedReport.id}`, JSON.stringify(currentParameters));
        localStorage.setItem(`report_params_${rawId}`, JSON.stringify(currentParameters));
      } catch (e) {
        console.warn("Could not save review status to localStorage", e);
      }
    }

    // Persist parameter approval states to PostgreSQL database
    const resolvedReviewItemId =
      selectedReport.labOrderItemId ||
      (rawId.startsWith("LOI") ? rawId : undefined) ||
      dbItemsRef.current.find(
        (it) =>
          (selectedReport.barcode && (it.barcode === selectedReport.barcode || it.sample_collection?.some((sc: any) => sc.barcode === selectedReport.barcode))) ||
          (selectedReport.sampleId && it.sample_collection?.some((sc: any) => sc.sample_collection_id === selectedReport.sampleId))
      )?.lab_order_item_id;

    if (resolvedReviewItemId) {
      const batchParams = currentParameters.map((p) => ({
        parameter_name: p.parameter,
        result_value: p.result || "",
        result_status: p.approved ? "Approved" : "Completed",
        abnormal_flag: p.status === "Critical" ? "CRITICAL" : p.status === "Abnormal" ? "HIGH" : "NORMAL",
        unit: p.unit || undefined,
        reference_range: p.referenceRange || undefined,
      }));

      await labResultApi.batchSave({
        lab_order_item_id: resolvedReviewItemId,
        barcode: selectedReport.barcode,
        sample_type: selectedReport.sampleType,
        markCompleted: true,
        comments: reviewComments || undefined,
        verified_by: currentUser?.username,
        parameters: batchParams,
      }).catch((err) => console.warn("Could not persist QC approval to database:", err));
    }

    if (proceedToApproval) {
      if (selectedReport.pendingTests && selectedReport.pendingTests.length > 0) {
        toast({
          title: "Cannot Approve Incomplete Report",
          description: `This lab order is waiting for ${selectedReport.pendingTests.join(", ")}. All tests must be completed before clinical approval.`,
          variant: "destructive",
        });
        return;
      }
      if (!canApproveReport(selectedReport)) {
        toast({
          title: "Approval Restricted",
          description:
            isLabTech && !selectedReport.isWalkIn
              ? "Lab Technicians can only approve standalone walk-in laboratory reports. Doctor-referred orders require clinical doctor approval."
              : "Only authorized Doctors, Administrators, or Lab Technicians (walk-in) can perform report approval.",
          variant: "destructive",
        });
        return;
      }
      handleOpenApproveResults({
        ...selectedReport,
        status: updatedStatus,
        overallDecision,
        reviewComments,
        parameters: currentParameters,
      });
    } else {
      toast({
        title: "Quality Review Submitted",
        description: `Report ${selectedReport.reportId} marked as ${updatedStatus}. Parameter approvals saved.`,
      });
      setViewMode("table");
    }
  };

  // Handlers for Approve Results
  const handleOpenApproveResults = (report: ReportItem) => {
    if (report.pendingTests && report.pendingTests.length > 0) {
      toast({
        title: "Cannot Approve Incomplete Report",
        description: `This lab order is waiting for ${report.pendingTests.join(", ")}. All tests must be completed before clinical approval.`,
        variant: "destructive",
      });
      return;
    }
    if (!canApproveReport(report)) {
      toast({
        title: "Approval Restricted",
        description:
          isLabTech && !report.isWalkIn
            ? "Lab Technicians can only approve standalone walk-in laboratory reports. Doctor-referred orders require clinical doctor approval."
            : "Only authorized Doctors, Administrators, or Lab Technicians (walk-in) can perform report approval.",
        variant: "destructive",
      });
      return;
    }
    setSelectedReport(report);
    setClinicalCorrelation(
      report.clinicalCorrelation ||
        `Clinical correlation for ${report.patientName}: Test results correlate with clinical observations.`,
    );
    setApprovalRemarks(
      report.approvalRemarks ||
        report.findingsSummary ||
        "All parameters verified and within acceptable limits.",
    );
    const defaultApproverName = isLabTech
      ? (currentUser?.username ? `${currentUser.username} (Lab Technician)` : "Authorized Lab Technician")
      : (currentUser?.username ? `Dr. ${currentUser.username}` : "Dr. Sarah Johnson");
    const defaultApproverRole = isLabTech
      ? "Authorized Lab Technician"
      : "Senior Pathologist";
    setApproverName(report.approverName || defaultApproverName);
    setApproverRole(report.approverRole || defaultApproverRole);
    setApprovalDateTime(report.approvalDate || new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }));
    setDigitalSignature(report.signatureUrl || "certified-default");
    setViewMode("approve-results");
  };

  const handleApplyDefaultSignature = () => {
    setDigitalSignature("certified-default");
    toast({
      title: "Digital Signature Attached",
      description: `Attached certified digital signature for ${approverName}.`,
    });
  };

  const handleRemoveSignature = () => {
    setDigitalSignature(null);
    if (signatureFileInputRef.current) {
      signatureFileInputRef.current.value = "";
    }
    toast({
      title: "Signature Removed",
      description: "Digital signature cleared from current report.",
    });
  };

  const handleSignatureFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setDigitalSignature(event.target?.result as string);
        toast({
          title: "Custom Signature Uploaded",
          description: `Uploaded digital signature image "${file.name}".`,
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleConfirmApproveAndSign = async (viewDeliveredDirectly = false) => {
    if (!selectedReport) return;
    if (selectedReport.pendingTests && selectedReport.pendingTests.length > 0) {
      toast({
        title: "Cannot Approve Incomplete Report",
        description: `This lab order is waiting for ${selectedReport.pendingTests.join(", ")}. All tests must be completed before clinical approval.`,
        variant: "destructive",
      });
      return;
    }
    if (!canApproveReport(selectedReport)) {
      toast({
        title: "Approval Restricted",
        description:
          isLabTech && !selectedReport.isWalkIn
            ? "Lab Technicians can only approve standalone walk-in laboratory reports. Doctor-referred orders require clinical doctor approval."
            : "Only authorized Doctors, Administrators, or Lab Technicians (walk-in) can perform report approval.",
        variant: "destructive",
      });
      return;
    }
    if (!digitalSignature) {
      toast({
        title: "Digital Signature Required",
        description:
          "Please attach or upload a digital signature before approving.",
        variant: "destructive",
      });
      return;
    }

    const nowFormatted = new Date().toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    let reportSavedToBackend = false;
    let reportPersistenceMessage = "";
    let actualSavedReportId: string | null = null;

    // 1. Mark all parameters approved for final diagnostic certification
    const certifiedParameters: QualityCheckParameter[] = (selectedReport.parameters || []).map((p) => ({
      ...p,
      approved: true,
    }));

    // 2. Generate the accredited PDF document
    let generatedPdfBase64: string | null = null;
    try {
      const pdfResult = generateLabReportPdf({
        reportId: selectedReport.reportId,
        requestId: selectedReport.requestId,
        barcode: selectedReport.barcode || getDisplayBarcode(selectedReport),
        sampleId: selectedReport.sampleId,
        patientName: selectedReport.patientName,
        patientId: selectedReport.patientId,
        patientPid: selectedReport.patientPid,
        patientAgeGender: selectedReport.patientAgeGender,
        patientAvatar: selectedReport.patientAvatar,
        patientEmail: selectedReport.patientEmail,
        doctorName: selectedReport.doctorName,
        doctorEmail: selectedReport.doctorEmail,
        testPanel: selectedReport.testPanel,
        sampleType: selectedReport.sampleType,
        collectedOn: selectedReport.generatedDate || nowFormatted,
        reportedOn: selectedReport.completedDate || approvalDateTime || nowFormatted,
        targetDate: selectedReport.targetDate || "—",
        generatedDate: selectedReport.generatedDate || nowFormatted,
        completedDate: selectedReport.completedDate || nowFormatted,
        findingsSummary: selectedReport.findingsSummary,
        clinicalRemarks: approvalRemarks || selectedReport.findingsSummary,
        clinicalCorrelation,
        approvalRemarks,
        approverName: approverName || (isLabTech ? (currentUser?.username || "Authorized Lab Technician") : "Sarah Johnson"),
        approverRole: approverRole || (isLabTech ? "Authorized Lab Technician" : "Senior Pathologist (MD, DNB)"),
        approvalDate: approvalDateTime,
        signatureUrl: digitalSignature,
        overallDecision: "Approved",
        parameters: certifiedParameters,
      });
      generatedPdfBase64 = pdfResult.pdfBase64;
    } catch (pdfErr) {
      console.error("Failed to generate accredited PDF document:", pdfErr);
    }

    try {
      const rawId = selectedReport.id.replace("rep-", "").replace("item-", "");

      // Resolve the actual persisted laboratory order and order item IDs:
      let resolvedLabOrderId = selectedReport.labOrderId;
      let resolvedOrderItemId = selectedReport.labOrderItemId;

      // 1. If not directly present on selectedReport, try to match from dbItemsRef:
      if (!resolvedLabOrderId || !resolvedOrderItemId) {
        const foundItem = dbItemsRef.current.find((it) =>
          (resolvedOrderItemId && it.lab_order_item_id === resolvedOrderItemId) ||
          (rawId && it.lab_order_item_id === rawId) ||
          (selectedReport.barcode && (it.barcode === selectedReport.barcode || it.sample_collection?.some((sc: any) => sc.barcode === selectedReport.barcode))) ||
          (selectedReport.sampleId && it.sample_collection?.some((sc: any) => sc.sample_collection_id === selectedReport.sampleId)) ||
          (selectedReport.requestId && (it.lab_order_item_id === selectedReport.requestId || it.lab_order_id === selectedReport.requestId))
        );
        if (foundItem) {
          if (!resolvedLabOrderId) resolvedLabOrderId = foundItem.lab_order_id;
          if (!resolvedOrderItemId) resolvedOrderItemId = foundItem.lab_order_item_id;
        }
      }

      // 2. If labOrderId still not found, check dbOrdersRef:
      if (!resolvedLabOrderId) {
        const foundOrder = dbOrdersRef.current.find((ord) =>
          ord.lab_order_id === selectedReport.requestId ||
          (ord as any).order_number === selectedReport.requestId ||
          ord.lab_order_id === selectedReport.labOrderId
        );
        if (foundOrder) {
          resolvedLabOrderId = foundOrder.lab_order_id;
        }
      }

      // 3. Fallbacks: if requestId or rawId are valid IDs:
      if (!resolvedLabOrderId && selectedReport.requestId && selectedReport.requestId.startsWith("LAB")) {
        resolvedLabOrderId = selectedReport.requestId;
      }
      if (!resolvedOrderItemId && rawId.startsWith("LOI")) {
        resolvedOrderItemId = rawId;
      }

      // Only attempt backend persistence if linked to a persisted laboratory order or order item:
      if (resolvedLabOrderId || resolvedOrderItemId || selectedReport.barcode) {
        if (generatedPdfBase64) {
          try {
            const response = await labReportApi.create({
              lab_order_id: resolvedLabOrderId || "",
              lab_order_item_id: resolvedOrderItemId,
              barcode: selectedReport.barcode,
              report_number: selectedReport.reportId.startsWith("RPT-PENDING-") ? undefined : selectedReport.reportId,
              report_status: "Generated",
              report_file: generatedPdfBase64,
              digital_signature: digitalSignature || undefined,
              parameters: certifiedParameters,
              clinical_correlation: clinicalCorrelation,
              overall_decision: "Approved",
              report_comment: JSON.stringify({
                text: approvalRemarks,
                clinicalCorrelation,
                overallDecision: "Approved",
                parameters: certifiedParameters,
              }),
            });
            reportSavedToBackend =
              response.data.success &&
              !!response.data.data?.lab_report_id &&
              !!response.data.data?.report_file;
            if (!reportSavedToBackend) {
              reportPersistenceMessage = "The backend did not confirm both the real report ID and saved PDF. The report is not available for delivery.";
            } else {
              const saved = response.data.data;
              actualSavedReportId = saved.lab_report_id;
              const updated: ReportItem = {
                ...selectedReport,
                id: saved.lab_report_id,
                reportId: saved.lab_report_id,
                labOrderId: saved.lab_order_id || resolvedLabOrderId,
                labOrderItemId: saved.lab_order_item_id || resolvedOrderItemId,
                status: "GENERATED",
                clinicalCorrelation,
                approvalRemarks,
                approverName,
                approverRole,
                approvalDate: approvalDateTime,
                signatureUrl: digitalSignature,
                reportFile: saved.report_file || generatedPdfBase64,
                parameters: certifiedParameters,
                overallDecision: "Approved",
                persisted: true,
                sentOn: undefined,
                deliveredOn: undefined,
              };
              setSelectedReport(updated);
              setReports((prev) => prev.map((item) => item.id === selectedReport.id ? updated : item));
            }
          } catch (error: any) {
            reportPersistenceMessage =
              error?.response?.data?.message ||
              "The approved report and PDF could not be saved to the backend.";
            console.warn("Could not save report PDF to backend database:", error);
          }
        } else {
          reportPersistenceMessage =
            "The PDF could not be generated, so the approved report was not saved for delivery.";
        }
      } else {
        reportPersistenceMessage =
          "This report is not linked to a persisted laboratory order and cannot be saved to the report archive. Please ensure the patient and laboratory order are registered in the database.";
      }

      if (reportSavedToBackend && typeof window !== "undefined") {
        try {
          const savedId = actualSavedReportId;
          localStorage.setItem(`report_status_${selectedReport.id}`, "GENERATED");
          if (savedId) localStorage.setItem(`report_status_${savedId}`, "GENERATED");
          if (resolvedOrderItemId) {
            localStorage.setItem(`report_status_${resolvedOrderItemId}`, "GENERATED");
            localStorage.setItem(`report_approved_${resolvedOrderItemId}`, "GENERATED");
            localStorage.setItem(`report_params_${resolvedOrderItemId}`, JSON.stringify(certifiedParameters));
            if (generatedPdfBase64) localStorage.setItem(`report_pdf_${resolvedOrderItemId}`, generatedPdfBase64);
          }
          if (selectedReport.labOrderItemIds && Array.isArray(selectedReport.labOrderItemIds)) {
            selectedReport.labOrderItemIds.forEach((oiId) => {
              localStorage.setItem(`report_status_${oiId}`, "GENERATED");
              localStorage.setItem(`report_approved_${oiId}`, "GENERATED");
              localStorage.setItem(`report_params_${oiId}`, JSON.stringify(certifiedParameters));
              if (generatedPdfBase64) localStorage.setItem(`report_pdf_${oiId}`, generatedPdfBase64);
            });
          }
          if (resolvedLabOrderId) {
            localStorage.setItem(`report_status_${resolvedLabOrderId}`, "GENERATED");
            localStorage.setItem(`report_approved_${resolvedLabOrderId}`, "GENERATED");
            if (generatedPdfBase64) localStorage.setItem(`report_pdf_${resolvedLabOrderId}`, generatedPdfBase64);
          }
          localStorage.setItem(`report_approved_${selectedReport.id}`, "GENERATED");
          if (savedId) localStorage.setItem(`report_approved_${savedId}`, "GENERATED");
          localStorage.setItem(`report_params_${selectedReport.id}`, JSON.stringify(certifiedParameters));
          if (savedId) localStorage.setItem(`report_params_${savedId}`, JSON.stringify(certifiedParameters));
          if (generatedPdfBase64) {
            localStorage.setItem(`report_pdf_${selectedReport.id}`, generatedPdfBase64);
            if (savedId) localStorage.setItem(`report_pdf_${savedId}`, generatedPdfBase64);
          }
        } catch (storageError) {
          console.warn("Could not cache saved report locally:", storageError);
        }
      }

      // 6. Update lab_result individual parameter rows to Approved status in database
      const itemToUpdate = resolvedOrderItemId || (rawId.startsWith("LOI") ? rawId : undefined);
      if (itemToUpdate) {
        const batchParams = certifiedParameters.map((p) => ({
          parameter_name: p.parameter,
          result_value: p.result || "",
          result_status: "Approved",
          abnormal_flag: p.status === "Critical" ? "CRITICAL" : p.status === "Abnormal" ? "HIGH" : "NORMAL",
          unit: p.unit || undefined,
          reference_range: p.referenceRange || undefined,
        }));

        await labResultApi.batchSave({
          lab_order_item_id: itemToUpdate,
          barcode: selectedReport.barcode,
          sample_type: selectedReport.sampleType,
          markCompleted: true,
          comments: approvalRemarks || undefined,
          verified_by: approverName,
          parameters: batchParams,
        }).catch((err) => console.warn("Could not persist parameter approval batch to database:", err));
      }

      // 7. Update lab_order_item status to Report Generated
      if (itemToUpdate) {
        await labOrderItemApi
          .update(itemToUpdate, {
            item_status: "Report Generated",
            remarks: approvalRemarks || "Report Approved & Digitally Signed",
          })
          .catch((e) => console.warn("Could not update lab order item status:", e));
      }

      fetchRealData();
    } catch (err) {
      console.warn("Could not persist approval state and PDF to database:", err);
      if (!reportPersistenceMessage) {
        reportPersistenceMessage =
          "The approved report could not be saved to the backend.";
      }
    }

    toast({
      title: reportSavedToBackend
        ? "Report Approved & PDF Saved"
        : "Report Not Saved for Delivery",
      description: reportSavedToBackend
        ? `Report ${actualSavedReportId} was saved with its generated PDF and authenticated approver.`
        : reportPersistenceMessage ||
            "The report is not available in the archive until it is saved with its generated PDF.",
      variant: reportSavedToBackend ? "default" : "destructive",
    });

    if (viewDeliveredDirectly) {
      setViewMode("delivered-status");
    } else {
      setViewMode("table");
    }
  };

  // Handlers for Delivered Status View
  const handleOpenDeliveredStatus = (report: ReportItem) => {
    setSelectedReport(report);
    setViewMode("delivered-status");
  };

  const handlePrintReport = (report: ReportItem) => {
    const certifiedParameters = (report.parameters || []).map((p) => ({
      ...p,
      approved: true,
    }));
    openLabReportPdfPreview(
      {
        reportId: report.reportId,
        requestId: report.requestId,
        barcode: report.barcode || getDisplayBarcode(report),
        sampleId: report.sampleId,
        patientName: report.patientName,
        patientId: report.patientId,
        patientPid: report.patientPid,
        patientAgeGender: report.patientAgeGender,
        patientAvatar: report.patientAvatar,
        patientEmail: report.patientEmail,
        doctorName: report.doctorName,
        doctorEmail: report.doctorEmail,
        testPanel: report.testPanel,
        sampleType: report.sampleType,
        collectedOn: report.generatedDate || new Date().toLocaleDateString("en-GB"),
        reportedOn:
          report.completedDate ||
          report.approvalDate ||
          report.generatedDate ||
          new Date().toLocaleDateString("en-GB"),
        targetDate: report.targetDate || "—",
        generatedDate: report.generatedDate,
        completedDate: report.completedDate,
        findingsSummary: report.findingsSummary,
        clinicalRemarks: report.approvalRemarks || report.findingsSummary,
        clinicalCorrelation: report.clinicalCorrelation,
        approvalRemarks: report.approvalRemarks,
        approverName: report.approverName || "Sarah Johnson",
        approverRole: report.approverRole || "Senior Pathologist (MD, DNB)",
        approvalDate: report.approvalDate,
        signatureUrl: report.signatureUrl,
        overallDecision: report.overallDecision || "Approved",
        parameters: certifiedParameters,
      },
      report.reportId
    );
    toast({
      title: "Opening Diagnostic Report PDF",
      description: `Opening PDF preview for ${report.patientName} (${report.reportId}).`,
    });
  };

  const handleDownloadReportPdf = (report: ReportItem) => {
    const certifiedParameters = (report.parameters || []).map((p) => ({
      ...p,
      approved: true,
    }));
    downloadLabReportPdf({
      reportId: report.reportId,
      requestId: report.requestId,
      barcode: report.barcode || getDisplayBarcode(report),
      sampleId: report.sampleId,
      patientName: report.patientName,
      patientId: report.patientId,
      patientPid: report.patientPid,
      patientAgeGender: report.patientAgeGender,
      patientAvatar: report.patientAvatar,
      patientEmail: report.patientEmail,
      doctorName: report.doctorName,
      doctorEmail: report.doctorEmail,
      testPanel: report.testPanel,
      sampleType: report.sampleType,
      collectedOn: report.generatedDate || new Date().toLocaleDateString("en-GB"),
      reportedOn:
        report.completedDate ||
        report.approvalDate ||
        report.generatedDate ||
        new Date().toLocaleDateString("en-GB"),
      targetDate: report.targetDate || "—",
      generatedDate: report.generatedDate,
      completedDate: report.completedDate,
      findingsSummary: report.findingsSummary,
      clinicalRemarks: report.approvalRemarks || report.findingsSummary,
      clinicalCorrelation: report.clinicalCorrelation,
      approvalRemarks: report.approvalRemarks,
      approverName: report.approverName || "Sarah Johnson",
      approverRole: report.approverRole || "Senior Pathologist (MD, DNB)",
      approvalDate: report.approvalDate,
      signatureUrl: report.signatureUrl,
      overallDecision: report.overallDecision || "Approved",
      parameters: certifiedParameters,
    });
    toast({
      title: "PDF Report Downloaded",
      description: `Diagnostic report for ${report.patientName} saved as PDF.`,
    });
  };

  const handleViewPortalReport = (portalName: string) => {
    if (selectedReport) {
      handlePrintReport(selectedReport);
    } else {
      toast({
        title: `Viewing in ${portalName}`,
        description: "Opening portal preview.",
      });
    }
  };

  const handleGenerateReport = (id: string) => {
    setReports((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: "GENERATED" } : r)),
    );
    try {
      localStorage.setItem(`report_approved_${id}`, "GENERATED");
    } catch {}
    toast({
      title: "Report Generated",
      description: "Diagnostic report compiled and certified for dispatch.",
    });
  };

  const filteredReports = useMemo(() => {
    return reports.filter((rep) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        rep.patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rep.requestId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rep.reportId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (rep.barcode && rep.barcode.toLowerCase().includes(searchQuery.toLowerCase())) ||
        getDisplayBarcode(rep).toLowerCase().includes(searchQuery.toLowerCase()) ||
        rep.doctorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rep.testPanel.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === "ALL" || rep.status === statusFilter;

      return matchesSearch && matchesStatus;
    }).sort(compareReportItems);
  }, [reports, searchQuery, statusFilter]);

  const generatedCount = useMemo(
    () => reports.filter((r) => r.status === "GENERATED").length,
    [reports],
  );
  const reviewedCount = useMemo(
    () => reports.filter((r) => r.status === "REVIEWED").length,
    [reports],
  );
  const reviewCount = useMemo(
    () => reports.filter((r) => r.status === "UNDER_REVIEW").length,
    [reports],
  );
  const draftCount = useMemo(
    () => reports.filter((r) => r.status === "DRAFT").length,
    [reports],
  );
  const criticalCount = useMemo(
    () => reports.filter((r) => r.status === "CRITICAL").length,
    [reports],
  );
  const pendingReportCount = useMemo(
    () => reports.filter((r) => r.status !== "GENERATED").length,
    [reports],
  );

  /* ---------- Admin Dashboard Horizontal KPI Track Scroll State ---------- */
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    updateScrollButtons();
    el.addEventListener("scroll", updateScrollButtons, { passive: true });
    window.addEventListener("resize", updateScrollButtons);
    return () => {
      el.removeEventListener("scroll", updateScrollButtons);
      window.removeEventListener("resize", updateScrollButtons);
    };
  }, [updateScrollButtons]);

  const handleKpiScroll = (direction: "left" | "right") => {
    const el = trackRef.current;
    if (!el) return;
    const scrollAmount = 450;
    el.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  /* ---------- KPI Cards configuration (Admin Dashboard style) ---------- */
  const kpiCards = useMemo(
    () => [
      {
        id: "total-reports",
        label: "Total Reports",
        subLabel: "Diagnostic reports in queue",
        value: reports.length,
        tag: "Total",
        bg: "#D6E3FF",
        valueColor: "#00488D",
        iconBg: "rgba(255, 255, 255, 0.40)",
        icon: <FileText className="w-[17px] h-[17px]" color="#00488D" />,
        isActive: statusFilter === "ALL",
        onClick: () => setStatusFilter("ALL"),
      },
      {
        id: "report-generated",
        label: "Report Generated",
        subLabel: "Approved & digitally signed",
        value: generatedCount,
        tag: `${reports.length > 0 ? Math.round((generatedCount / reports.length) * 100) : 0}%`,
        bg: "rgba(0, 200, 150, 0.12)",
        valueColor: "#00A87E",
        iconBg: "rgba(255, 255, 255, 0.40)",
        icon: <CheckCircle2 className="w-[17px] h-[17px]" color="#00A87E" />,
        isActive: statusFilter === "GENERATED",
        onClick: () => setStatusFilter((prev) => (prev === "GENERATED" ? "ALL" : "GENERATED")),
      },
      {
        id: "report-pending",
        label: "Report Pending",
        subLabel: "Awaiting approval / sign",
        value: pendingReportCount,
        tag: "Pending",
        bg: "rgba(255, 107, 53, 0.12)",
        valueColor: "#7B3200",
        iconBg: "#FFDBCB",
        icon: <Clock className="w-[17px] h-[17px]" color="#7B3200" />,
        isActive: statusFilter === "UNDER_REVIEW",
        onClick: () => setStatusFilter((prev) => (prev === "UNDER_REVIEW" ? "ALL" : "UNDER_REVIEW")),
      },
    ],
    [reports.length, generatedCount, pendingReportCount, statusFilter]
  );

  return (
    <div className="min-h-screen flex bg-[#f8fafc] text-slate-800 antialiased selection:bg-blue-100 font-sans">
      {/* Global Lab Navigation Sidebar */}
      <LabNav
        activeTab="Report Generation"
        onTabChange={() => setViewMode("table")}
      />

      {/* Main Content Area */}
      <div className="flex-1 ml-64 min-h-screen flex flex-col min-w-0 bg-[#f8fafc]">
        {viewMode === "preview" && selectedReport ? (
          /* ========================================================================= */
          /* BEGIN: Clinical Precision Diagnostics - Preview Report View               */
          /* ========================================================================= */
          <main
            className="flex-1 bg-white overflow-y-auto px-6 sm:px-12 py-10 flex flex-col justify-between"
            data-purpose="report-preview-document"
          >
            <div className="max-w-[1020px] w-full mx-auto">
              {/* Top Navigation Back Button */}
              <div className="mb-6 print-hide">
                <button
                  type="button"
                  onClick={() => setViewMode(returnView)}
                  className="inline-flex items-center text-[13.5px] font-semibold text-[#0284c7] hover:text-[#0369a1] transition-colors cursor-pointer"
                >
                  <svg
                    className="w-4 h-4 mr-1 stroke-[2.5]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M15.75 19.5L8.25 12l7.5-7.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {returnView === "delivered-status" ? "Back to Delivery Details" : "Back to Reports"}
                </button>
              </div>

              {/* Overdue Warning Banner */}
              {isReportOverdue(selectedReport) && (
                <div className="mb-6 rounded-xl border border-rose-300 bg-rose-50/80 px-4 py-3 text-sm text-rose-900 flex items-center justify-between print-hide">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-2.5 w-2.5 rounded-full bg-rose-600 animate-pulse" />
                    <span className="font-bold text-rose-800">REPORT OVERDUE:</span>
                    <span>Target completion date was {selectedReport.targetDate || "passed"}. Expedite report dispatch immediately.</span>
                  </div>
                  <span className="px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide bg-rose-600 text-white rounded">
                    OVERDUE
                  </span>
                </div>
              )}

              {/* BEGIN: ReportHeader */}
              <header className="text-center pt-2">
                <h2 className="text-2xl lg:text-[26px] font-black tracking-wider text-black uppercase">
                  CLINICAL PRECISION DIAGNOSTICS
                </h2>
                <p className="text-[11px] font-semibold tracking-widest text-gray-800 uppercase mt-1">
                  EXCELLENCE IN MEDICAL TESTING &amp; RESEARCH
                </p>
                <p className="text-[11px] text-gray-600 mt-1 font-normal">
                  123 Medical Plaza, Health District, NY 10001 | Ph: +1 (555) 012-3456 | Web: www.clinicalprecision.com
                </p>
                {/* Horizontal Thick Bar Separator */}
                <div className="w-full h-[2.5px] bg-black mt-3 mb-6" />
              </header>
              {/* END: ReportHeader */}

              {/* BEGIN: PatientAndSampleMetadata */}
              <section
                aria-label="Patient and Specimen Metadata"
                className="flex flex-col sm:flex-row items-center justify-between gap-6 py-2 px-1 mb-8"
              >
                {/* Patient Info with circular avatar */}
                <div className="flex items-center gap-5 w-full sm:w-1/2">
                  <div className="w-16 h-16 rounded-full overflow-hidden shrink-0 border-2 border-slate-100 shadow-sm flex items-center justify-center bg-[#E8F0FE]">
                    {selectedReport.patientAvatar ? (
                      <img
                        alt={`Patient ${selectedReport.patientName}`}
                        className="w-full h-full object-cover"
                        src={selectedReport.patientAvatar}
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <span className="text-[#00488D] font-bold text-xl select-none">
                        {selectedReport.patientName ? selectedReport.patientName.slice(0, 2).toUpperCase() : "P"}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-[130px_1fr] text-[13px] gap-y-1.5 font-medium">
                    <span className="font-bold text-black uppercase tracking-tight">
                      PATIENT NAME:
                    </span>
                    <span className="text-gray-900 font-semibold">
                      {selectedReport.patientName}
                    </span>
                    <span className="font-bold text-black uppercase tracking-tight">
                      PATIENT ID:
                    </span>
                    <span className="text-gray-900 font-mono">
                      {selectedReport.patientPid || selectedReport.patientId}
                    </span>
                    <span className="font-bold text-black uppercase tracking-tight">
                      AGE / GENDER:
                    </span>
                    <span className="text-gray-900">
                      {selectedReport.patientAgeGender || "-"}
                    </span>
                  </div>
                </div>

                {/* Sample Details */}
                <div className="w-full sm:w-1/2 flex justify-start sm:justify-end">
                  <div className="grid grid-cols-[130px_1fr] text-[13px] gap-y-1.5 font-medium">
                    <span className="font-bold text-black uppercase tracking-tight">
                      BARCODE:
                    </span>
                    <span className="text-gray-900 font-mono font-semibold">
                      {getDisplayBarcode(selectedReport)}
                    </span>
                    <span className="font-bold text-black uppercase tracking-tight">
                      TEST NAME:
                    </span>
                    <span className="text-gray-900 font-semibold">
                      {selectedReport.testPanel}
                    </span>
                    <span className="font-bold text-black uppercase tracking-tight">
                      COLLECTED ON:
                    </span>
                    <span className="text-gray-900">
                      {selectedReport.generatedDate || "-"}
                    </span>
                    <span className="font-bold text-black uppercase tracking-tight">
                      REPORTED ON:
                    </span>
                    <span className="text-gray-900">
                      {selectedReport.completedDate || selectedReport.approvalDate || selectedReport.generatedDate || "-"}
                    </span>
                    <span className="font-bold text-black uppercase tracking-tight">
                      TARGET DATE:
                    </span>
                    <span className="text-gray-900 font-semibold flex items-center gap-1.5">
                      <span className={isReportOverdue(selectedReport) ? "text-rose-700 font-bold" : ""}>
                        {selectedReport.targetDate || "-"}
                      </span>
                      {isReportOverdue(selectedReport) && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-600 text-white tracking-wide uppercase">
                          OVERDUE
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </section>
              {/* END: PatientAndSampleMetadata */}

              {/* BEGIN: LaboratoryTestResultsTable */}
              <section
                aria-label="Diagnostic Results Table"
                className="overflow-x-auto mb-8"
              >
                <table className="w-full text-left border border-black text-[13px] border-collapse">
                  <thead>
                    <tr className="bg-gray-100 font-bold text-black uppercase text-[11px] tracking-wider border border-black">
                      <th
                        className="py-2.5 px-4 font-bold border border-black"
                        scope="col"
                      >
                        PARAMETER
                      </th>
                      <th
                        className="py-2.5 px-4 text-center font-bold border border-black"
                        scope="col"
                      >
                        RESULT
                      </th>
                      <th
                        className="py-2.5 px-4 text-center font-bold border border-black"
                        scope="col"
                      >
                        UNIT
                      </th>
                      <th
                        className="py-2.5 px-4 text-center font-bold border border-black"
                        scope="col"
                      >
                        REFERENCE RANGE
                      </th>
                    </tr>
                  </thead>
                  <tbody className="text-gray-900 font-medium">
                    {(() => {
                      const paramList = selectedReport.parameters && selectedReport.parameters.length > 0 ? selectedReport.parameters : DEFAULT_QC_PARAMETERS;
                      return paramList.map((p, idx) => {
                        const showSubheader = p.testName && (idx === 0 || paramList[idx - 1]?.testName !== p.testName);
                        const statusLower = String(p.status || "").toLowerCase();
                        const isCritical = statusLower.includes("crit");
                        const isAbnormal = !isCritical && (statusLower.includes("abnormal") || statusLower.includes("high") || statusLower.includes("low") || statusLower.includes("warn"));

                        return (
                          <React.Fragment key={idx}>
                            {showSubheader && (
                              <tr className="bg-slate-100 font-bold text-slate-800 text-[11px] uppercase border border-black">
                                <td colSpan={4} className="py-2 px-4 border border-black bg-slate-100">
                                  <span className="text-blue-800 font-bold">
                                    TEST: {p.testName}
                                  </span>
                                </td>
                              </tr>
                            )}
                            <tr
                              className="hover:bg-slate-50/50 border border-black"
                            >
                              <td className="py-2 px-4 font-semibold text-gray-900 border border-black">
                                {p.parameter}
                              </td>
                              <td
                                className={`py-2 px-4 text-center font-mono border border-black ${
                                  isCritical
                                    ? "text-red-600 font-bold"
                                    : isAbnormal
                                    ? "text-[#ca8a04] font-bold"
                                    : "text-black font-medium"
                                }`}
                              >
                                {p.result}
                              </td>
                              <td className="py-2 px-4 text-center border border-black">
                                {p.unit || resolveStandardParameterUnit(p.parameter, selectedReport.testPanel) || "—"}
                              </td>
                              <td className="py-2 px-4 text-center border border-black">
                                {p.referenceRange || resolveStandardParameterRefRange(p.parameter, selectedReport.patientAgeGender, selectedReport.testPanel) || "—"}
                              </td>
                            </tr>
                          </React.Fragment>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </section>
              {/* END: LaboratoryTestResultsTable */}

              {/* BEGIN: ClinicalNotesAndSignatureSection */}
              <section
                aria-label="Clinical Remarks and Validation"
                className="flex flex-col lg:flex-row justify-between items-start gap-8 mb-8"
              >
                {/* Remarks & Correlation text */}
                <div className="space-y-4 max-w-xl text-[12.5px] leading-relaxed">
                  <div>
                    <h3 className="font-bold text-black uppercase tracking-tight">
                      CLINICAL REMARKS
                    </h3>
                    <p className="text-gray-700 mt-0.5">
                      {selectedReport.approvalRemarks ||
                        selectedReport.findingsSummary ||
                        "All parameters are within normal limits. The blood counts show no signs of anemia, infection, or clotting disorders at this time."}
                    </p>
                  </div>
                  <div>
                    <h3 className="font-bold text-black uppercase tracking-tight">
                      CLINICAL CORRELATION
                    </h3>
                    <p className="text-gray-700 mt-0.5">
                      {selectedReport.clinicalCorrelation ||
                        "Correlate clinically with patient's physical symptoms and history."}
                    </p>
                  </div>
                </div>

                {/* Digital Signature Card */}
                <div className="border border-black w-64 text-center bg-white shadow-none shrink-0 self-end lg:self-auto">
                  {/* Card Header */}
                  <div className="border-b border-black py-1.5 bg-gray-50/50">
                    <span className="text-[10px] font-bold tracking-wider text-black uppercase">
                      DIGITAL SIGNATURE
                    </span>
                  </div>
                  {/* Signature Body */}
                  <div className="py-4 px-3 flex flex-col items-center justify-center">
                    <div className="text-2xl font-normal text-gray-900 tracking-wide mb-1 font-serif italic">
                      {selectedReport.approverName || "Sarah Johnson"}
                    </div>
                    <div className="w-3/4 h-[0.75px] bg-gray-300 mb-2" />
                    <p className="font-bold text-black text-[10px] tracking-tight uppercase">
                      DR. {(selectedReport.approverName || "SARAH JOHNSON").toUpperCase()}
                    </p>
                    <p className="text-[9px] font-bold text-gray-800 uppercase mt-0.5">
                      {(selectedReport.approverRole || "SENIOR PATHOLOGIST (MD, DNB)").toUpperCase()}
                    </p>
                    <p className="text-[9px] font-medium text-gray-700 tracking-tight uppercase mt-0.5">
                      REG NO: MC-209455
                    </p>
                  </div>
                </div>
              </section>
              {/* END: ClinicalNotesAndSignatureSection */}

              {/* BEGIN: Disclaimer */}
              <footer className="pt-2 border-t border-black mb-10">
                <p className="text-[10.5px] leading-tight text-gray-800">
                  <span className="font-bold text-black uppercase">
                    DISCLAIMER
                  </span>
                  <br />
                  This report is for diagnostic purposes and should be interpreted by a registered medical practitioner. Laboratory results are subject to clinical variation.
                </p>
              </footer>
              {/* END: Disclaimer */}

              {/* BEGIN: ActionButtons */}
              <div className="flex items-center justify-between pt-2 pb-6 border-t border-transparent print-hide">
                {/* Back Button */}
                <button
                  onClick={() => setViewMode(returnView)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#9ca3af] hover:bg-[#8e95a1] text-gray-900 font-semibold text-sm rounded shadow-sm transition cursor-pointer"
                  type="button"
                >
                  <svg
                    className="w-4 h-4 text-gray-900"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M10 19l-7-7m0 0l7-7m-7 7h18"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>Back</span>
                </button>
                {/* Action Buttons: Open/Print PDF + Download PDF */}
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handlePrintReport(selectedReport)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#4f46e5] hover:bg-[#4338ca] text-white font-semibold text-sm rounded shadow-sm transition cursor-pointer"
                    type="button"
                  >
                    <FileText className="w-4 h-4 text-white" />
                    <span>Open / Print PDF</span>
                  </button>
                  <button
                    onClick={() => handleDownloadReportPdf(selectedReport)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0b457f] hover:bg-[#093a6b] text-white font-semibold text-sm rounded shadow-sm transition cursor-pointer"
                    type="button"
                  >
                    <Download className="w-4 h-4 text-white" />
                    <span>Download PDF</span>
                  </button>
                </div>
              </div>
              {/* END: ActionButtons */}
            </div>
          </main>
        ) : viewMode === "delivered-status" && selectedReport ? (
          /* ========================================================================= */
          /* BEGIN: Report Delivered Successfully View                                */
          /* ========================================================================= */
          <main
            className="flex-1 flex flex-col items-center pt-12 pb-24 px-8 overflow-y-auto bg-[#f8fafc]"
            data-purpose="report-transfer-content"
          >
            <div className="w-full max-w-4xl">
              {/* Back to Reports Navigation Link */}
              <div className="mb-6">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className="inline-flex items-center text-[13.5px] font-semibold text-[#0284c7] hover:text-[#0369a1] transition-colors cursor-pointer"
                >
                  <svg
                    className="w-4 h-4 mr-1 stroke-[2.5]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M15.75 19.5L8.25 12l7.5-7.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Back to Reports
                </button>
              </div>

              {/* BEGIN: Success Header Section */}
              <div
                className="flex items-center gap-5 mb-10 pl-1"
                data-purpose="status-header"
              >
                {/* Success Badge Icon */}
                <div className="flex items-center justify-center w-14 h-14 rounded-full bg-[#10b981] text-white shadow-[0_10px_25px_-5px_rgba(34,197,94,0.35)] shrink-0">
                  <svg
                    className="w-8 h-8 stroke-[3]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M5 13l4 4L19 7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                {/* Status Text */}
                <div>
                  <h2 className="text-[28px] font-bold text-slate-900 tracking-tight leading-none mb-2">
                    Report Approval and Storage Status
                  </h2>
                  <p className="text-slate-500 text-base font-normal">
                    Approval, PDF persistence, portal delivery, and patient email delivery are tracked separately.
                  </p>
                </div>
              </div>
              {/* END: Success Header Section */}

              {/* BEGIN: Delivered To Card */}
              <section
                className="bg-white rounded-xl border border-slate-200 shadow-sm p-8 mb-8"
                data-purpose="recipients-card"
              >
                <h3 className="text-xl font-bold text-slate-900 mb-6">
                  Portal Delivery Status
                </h3>
                {/* Recipient List */}
                <div className="divide-y divide-slate-100">
                  {/* Recipient 1: Patient Portal */}
                  <div className="py-5 first:pt-0 last:pb-0 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      {/* Avatar Circle Placeholder */}
                      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                        <svg
                          className="w-6 h-6"
                          fill="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            clipRule="evenodd"
                            d="M12 2a5 5 0 100 10 5 5 0 000-10zm-7 18a7 7 0 0114 0H5z"
                            fillRule="evenodd"
                          />
                        </svg>
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-slate-900 leading-tight">
                          Patient Portal
                        </h4>
                        <p className="text-sm text-slate-500 mt-1 font-mono">
                          {selectedReport.patientEmail || "-"}
                        </p>
                      </div>
                    </div>
                    {/* Action & Status */}
                    <div className="flex items-center gap-8">
                      <span className="text-sm font-semibold text-slate-600">
                        {selectedReport.portalDeliveredOn ? `Delivered ${selectedReport.portalDeliveredOn}` : "Not delivered"}
                      </span>
                      <button
                        onClick={() => handleViewPortalReport("Patient Portal")}
                        className="px-7 py-2 text-sm font-semibold text-blue-600 hover:text-blue-700 bg-transparent border border-slate-200 hover:border-blue-400 rounded-lg transition-colors cursor-pointer"
                        type="button"
                      >
                        View
                      </button>
                    </div>
                  </div>

                  {/* Recipient 2: Doctor Portal */}
                  <div className="py-5 first:pt-0 last:pb-0 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      {/* Avatar Circle Placeholder */}
                      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                        <svg
                          className="w-6 h-6"
                          fill="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            clipRule="evenodd"
                            d="M12 2a5 5 0 100 10 5 5 0 000-10zm-7 18a7 7 0 0114 0H5z"
                            fillRule="evenodd"
                          />
                        </svg>
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-slate-900 leading-tight">
                          Doctor Portal
                        </h4>
                        <p className="text-sm text-slate-500 mt-1 font-normal">
                          {selectedReport.doctorName || "Attending Physician"}
                        </p>
                        <p className="text-xs text-slate-400 font-mono">
                          {selectedReport.doctorEmail || "-"}
                        </p>
                      </div>
                    </div>
                    {/* Action & Status */}
                    <div className="flex items-center gap-8">
                      <span className="text-sm font-semibold text-slate-600">
                        {selectedReport.portalDeliveredOn ? `Delivered ${selectedReport.portalDeliveredOn}` : "Not delivered"}
                      </span>
                      <button
                        onClick={() => handleViewPortalReport("Doctor Portal")}
                        className="px-7 py-2 text-sm font-semibold text-blue-600 hover:text-blue-700 bg-transparent border border-slate-200 hover:border-blue-400 rounded-lg transition-colors cursor-pointer"
                        type="button"
                      >
                        View
                      </button>
                    </div>
                  </div>
                </div>
              </section>
              {/* END: Delivered To Card */}

              {/* BEGIN: Accredited PDF Diagnostic Document Card */}
              <section
                className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                data-purpose="pdf-document-card"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600 shrink-0 shadow-xs">
                    <FileText className="w-6 h-6 stroke-[2]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900">
                        Accredited Clinical PDF Report
                      </h4>
                      {selectedReport.persisted && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">Stored in DB</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedReport.persisted ? `Saved report ${selectedReport.reportId}` : `Not saved to the report database (${selectedReport.reportId})`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenPreview(selectedReport, "delivered-status")}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Preview Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintReport(selectedReport)}
                    className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    title="Open PDF Document"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Open PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadReportPdf(selectedReport)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0b457f] hover:bg-[#093a6b] rounded-lg shadow-sm transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download PDF</span>
                  </button>
                </div>
              </section>
              {/* END: Accredited PDF Diagnostic Document Card */}

              {/* BEGIN: Delivery Details Card */}
              <section
                className="bg-white rounded-xl border border-slate-200 shadow-sm p-8"
                data-purpose="details-card"
              >
                <h3 className="text-xl font-bold text-slate-900 mb-6">
                  Delivery Details
                </h3>
                {/* Key-Value Information Grid */}
                <div className="space-y-4 max-w-xl">
                  {/* Sent On */}
                  <div className="flex items-center justify-between">
                    <span className="text-base font-medium text-slate-700">
                      Patient Email Sent On
                    </span>
                    <span className="text-base font-bold text-slate-900">
                      {selectedReport.sentOn || "-"}
                    </span>
                  </div>
                  {/* Delivered On */}
                  <div className="flex items-center justify-between">
                    <span className="text-base font-medium text-slate-700">
                      Portal Delivered On
                    </span>
                    <span className="text-base font-bold text-slate-900">
                      {selectedReport.portalDeliveredOn || "-"}
                    </span>
                  </div>
                  {/* Report ID */}
                  <div className="flex items-center justify-between">
                    <span className="text-base font-medium text-slate-700">
                      Report ID
                    </span>
                    <span className="text-base font-bold text-slate-900 font-mono">
                      {selectedReport.reportId}
                    </span>
                  </div>
                </div>
              </section>
              {/* END: Delivery Details Card */}

              {/* Bottom Action Buttons */}
              <div className="flex items-center justify-between pt-8">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className="px-6 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors cursor-pointer"
                >
                  ← Back to Reports
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/lab/report-transfer")}
                  className="px-6 py-2.5 bg-[#0b457f] hover:bg-[#093a6b] text-white text-sm font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  Go to Report Transfer Log →
                </button>
              </div>
            </div>
          </main>
        ) : viewMode === "approve-results" && selectedReport ? (
          /* ========================================================================= */
          /* BEGIN: Approve Results View                                              */
          /* ========================================================================= */
          <main
            className="flex-1 overflow-y-auto bg-white p-8 lg:p-12"
            data-purpose="approve-results-view"
          >
            <div className="max-w-6xl mx-auto">
              {/* Back to Reports navigation link */}
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className="inline-flex items-center text-[13.5px] font-semibold text-[#0284c7] hover:text-[#0369a1] transition-colors cursor-pointer"
                >
                  <svg
                    className="w-4 h-4 mr-1 stroke-[2.5]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M15.75 19.5L8.25 12l7.5-7.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Back to Reports
                </button>
              </div>

              {/* Page Title & Subtitle Header */}
              <header className="mb-8" data-purpose="page-header">
                {isReportOverdue(selectedReport) && (
                  <div className="mb-6 p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between text-rose-900 gap-3">
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-rose-900">
                          This Diagnostic Report Exceeded Target Date ({selectedReport.targetDate})
                        </p>
                        <p className="text-[11px] text-rose-700">
                          Expedite review, certification and delivery to attending physician and patient.
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-600 text-white tracking-wider uppercase shrink-0">
                      OVERDUE
                    </span>
                  </div>
                )}
                <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                  Approve Results
                </h2>
                <p className="text-sm lg:text-base text-slate-500 mt-1.5 font-normal">
                  Add clinical correlation and approve the results.
                </p>
              </header>

              {/* Upper Grid: Patient Info & Clinical Correlation / Remarks */}
              <section
                className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6"
                data-purpose="upper-details-grid"
              >
                {/* Patient Information Card */}
                <article
                  className="border border-slate-200 rounded-2xl p-7 flex flex-col justify-between bg-white shadow-2xs"
                  data-purpose="patient-info-card"
                >
                  <div>
                    {/* Card Section Title */}
                    <span className="text-xs font-bold tracking-wider text-[#353ec2] uppercase">
                      PATIENT INFORMATION
                    </span>

                    {/* Patient Profile Details */}
                    <div className="flex items-center gap-4 mt-5 mb-8">
                      {selectedReport.patientAvatar ? (
                        <img
                          alt={selectedReport.patientName}
                          className="w-14 h-14 rounded-full object-cover border border-slate-100 ring-2 ring-slate-100"
                          src={selectedReport.patientAvatar}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = "none";
                          }}
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-[#E8F0FE] text-[#00488D] border border-blue-200/60 ring-2 ring-slate-100 flex items-center justify-center font-bold text-lg select-none">
                          {selectedReport.patientName ? selectedReport.patientName.slice(0, 2).toUpperCase() : "P"}
                        </div>
                      )}
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 leading-snug">
                          {selectedReport.patientName}
                        </h3>
                        <p className="text-xs text-slate-500 font-medium mt-0.5 font-mono">
                          PID:{" "}
                          {selectedReport.patientPid ||
                            selectedReport.patientId ||
                            "-"}
                        </p>
                        <p className="text-xs text-slate-400 font-normal mt-0.5">
                          {selectedReport.patientAgeGender || "-"}
                        </p>
                      </div>
                    </div>

                    {/* Meta Information List */}
                    <div className="space-y-5">
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">
                          BARCODE
                        </p>
                        <p className="text-sm font-bold text-slate-800 mt-1 font-mono">
                          {getDisplayBarcode(selectedReport)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">
                          TEST / PROFILE
                        </p>
                        <p className="text-sm font-semibold text-slate-800 mt-1">
                          {selectedReport.testPanel}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">
                          COMPLETED ON
                        </p>
                        <p className="text-sm font-semibold text-slate-800 mt-1">
                          {selectedReport.completedDate ||
                            selectedReport.generatedDate}
                        </p>
                      </div>
                      {selectedReport.targetDate && (
                        <div>
                          <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">
                            TARGET DATE
                          </p>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className={`text-sm font-bold ${isReportOverdue(selectedReport) ? "text-rose-700" : "text-slate-800"}`}>
                              {selectedReport.targetDate}
                            </span>
                            {isReportOverdue(selectedReport) && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-600 text-white tracking-wide uppercase">
                                OVERDUE
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </article>

                {/* Right Side Stack: Clinical Correlation + Remarks */}
                <div
                  className="flex flex-col gap-6"
                  data-purpose="right-stack-cards"
                >
                  {/* Clinical Correlation Card */}
                  <article className="border border-slate-200 rounded-2xl p-7 bg-white shadow-2xs">
                    <span className="text-xs font-bold tracking-wider text-[#353ec2] uppercase block mb-4">
                      CLINICAL CORRELATION
                    </span>
                    <div className="border border-slate-200 rounded-xl p-3.5 bg-white min-h-[110px] focus-within:border-blue-500 transition-colors">
                      <textarea
                        value={clinicalCorrelation}
                        onChange={(e) => setClinicalCorrelation(e.target.value)}
                        className="w-full h-full text-sm text-slate-700 leading-relaxed font-normal resize-none focus:outline-none bg-transparent"
                        rows={3}
                        placeholder="Add clinical correlation..."
                      />
                    </div>
                  </article>

                  {/* Remarks / Comments Card */}
                  <article className="border border-slate-200 rounded-2xl p-7 bg-white shadow-2xs">
                    <span className="text-xs font-bold tracking-wider text-[#353ec2] uppercase block mb-4">
                      REMARKS / COMMENTS
                    </span>
                    <div className="border border-slate-200 rounded-xl p-3.5 bg-white min-h-[85px] flex items-start focus-within:border-blue-500 transition-colors">
                      <textarea
                        value={approvalRemarks}
                        onChange={(e) => setApprovalRemarks(e.target.value)}
                        className="w-full h-full text-sm text-slate-700 leading-relaxed font-normal resize-none focus:outline-none bg-transparent"
                        rows={2}
                        placeholder="Add comments or remarks..."
                      />
                    </div>
                  </article>
                </div>
              </section>

              {/* Bottom Card: Approval & Digital Signature */}
              <section
                className="border border-slate-200 rounded-2xl p-7 lg:p-8 bg-white shadow-2xs"
                data-purpose="approval-card"
              >
                {/* Section Title */}
                <span className="text-xs font-bold tracking-wider text-[#353ec2] uppercase block mb-6">
                  APPROVAL
                </span>

                {/* Two Column Content */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mb-6">
                  {/* Approver Details (Left Column) */}
                  <div className="lg:col-span-5 space-y-6">
                    <div>
                      <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">
                        APPROVED BY
                      </p>
                      <h4 className="text-base font-bold text-[#0e3b70] mt-1">
                        {approverName}
                      </h4>
                      <p className="text-xs text-slate-500 font-normal mt-0.5">
                        {approverRole}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">
                        APPROVAL DATE &amp; TIME
                      </p>
                      <p className="text-sm font-semibold text-slate-800 mt-1">
                        {approvalDateTime}
                      </p>
                    </div>
                  </div>

                  {/* Digital Signature Box (Right Column) */}
                  <div className="lg:col-span-7">
                    {/* Hidden file input for uploading custom signature */}
                    <input
                      type="file"
                      ref={signatureFileInputRef}
                      onChange={handleSignatureFileUpload}
                      accept="image/*"
                      className="hidden"
                    />

                    {/* Header with Actions */}
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-bold tracking-wider text-[#353ec2] uppercase">
                        DIGITAL SIGNATURE
                      </span>
                      <div className="flex items-center gap-4 text-xs font-bold text-[#2e37c4]">
                        <button
                          type="button"
                          onClick={handleRemoveSignature}
                          className="hover:underline uppercase tracking-wide cursor-pointer"
                        >
                          REMOVE
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (signatureFileInputRef.current) {
                              signatureFileInputRef.current.click();
                            } else {
                              handleApplyDefaultSignature();
                            }
                          }}
                          className="hover:underline uppercase tracking-wide cursor-pointer"
                        >
                          ADD
                        </button>
                      </div>
                    </div>

                    {/* Upload Area / Dropzone */}
                    <div
                      onClick={() => {
                        if (!digitalSignature) {
                          handleApplyDefaultSignature();
                        } else if (signatureFileInputRef.current) {
                          signatureFileInputRef.current.click();
                        }
                      }}
                      className="border border-slate-200 bg-slate-50/50 rounded-2xl h-44 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-50 transition-colors p-4"
                      data-purpose="signature-dropzone"
                      title={
                        digitalSignature
                          ? "Click to replace signature"
                          : "Click to add digital signature"
                      }
                    >
                      {digitalSignature === "certified-default" ? (
                        <div className="flex flex-col items-center justify-center select-none">
                          <span className="font-serif italic text-3xl text-[#0b4079] tracking-wider font-bold">
                            {approverName || (isLabTech ? "Authorized Lab Technician" : "Dr. Sarah Johnson")}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 mt-1">
                            Digitally Signed &amp; Timestamped • SHA256: 4f8b2e...
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full mt-3">
                            <svg
                              className="w-3.5 h-3.5 fill-current"
                              viewBox="0 0 20 20"
                            >
                              <path
                                clipRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                fillRule="evenodd"
                              />
                            </svg>
                            {isLabTech ? "Authorized Lab Technician Signature" : "Certified Pathologist Signature"}
                          </span>
                        </div>
                      ) : digitalSignature ? (
                        <div className="flex flex-col items-center justify-center">
                          <img
                            src={digitalSignature}
                            alt="Uploaded Digital Signature"
                            className="max-h-24 max-w-full object-contain"
                          />
                          <span className="text-[11px] font-mono text-slate-400 mt-2">
                            Custom Signature Attached • Verified
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-400">
                          <svg
                            className="w-12 h-12 text-slate-600 stroke-[1.5]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <span className="text-xs text-slate-500 font-medium mt-2">
                            Click to upload signature or click ADD
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Footer / Final Action Button */}
                <div className="flex justify-end items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmApproveAndSign(false)}
                    className="inline-flex items-center gap-2 bg-[#12a136] hover:bg-[#0f8b2e] text-white px-7 py-3 rounded-xl font-semibold text-sm shadow-sm transition duration-150 ease-in-out cursor-pointer"
                    data-purpose="approve-sign-button"
                  >
                    <span>Approve &amp; Sign</span>
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M14 5l7 7m0 0l-7 7m7-7H3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmApproveAndSign(true)}
                    className="inline-flex items-center gap-2 bg-[#0b457f] hover:bg-[#093a6b] text-white px-6 py-3 rounded-xl font-semibold text-sm shadow-sm transition duration-150 ease-in-out cursor-pointer"
                  >
                    <span>Approve &amp; View Delivery Status</span>
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M14 5l7 7m0 0l-7 7m7-7H3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </section>
            </div>
          </main>
        ) : viewMode === "quality-check" && selectedReport ? (
          /* ========================================================================= */
          /* BEGIN: Quality Check - Review Results View                               */
          /* ========================================================================= */
          <main
            className="flex-1 flex flex-col min-w-0 bg-[#f8fafc]"
            data-purpose="quality-check-view"
          >
            {/* Top Header Banner */}
            <header className="px-8 py-6 border-b border-slate-200 bg-white md:max-lg:px-4 md:max-lg:py-4">
              {/* Back to Reports navigation link */}
              <div className="mb-2">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className="inline-flex items-center text-[13.5px] font-semibold text-[#0284c7] hover:text-[#0369a1] transition-colors cursor-pointer"
                >
                  <svg
                    className="w-4 h-4 mr-1 stroke-[2.5]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M15.75 19.5L8.25 12l7.5-7.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Back to Reports
                </button>
              </div>
              {/* Overdue alert banner if report is overdue */}
              {isReportOverdue(selectedReport) && (
                <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between text-rose-900 gap-3">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-rose-900">
                        This Quality Check Exceeded Target Date ({selectedReport.targetDate})
                      </p>
                      <p className="text-[11px] text-rose-700">
                        Please review QC parameters promptly to expedite final authorization.
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-600 text-white tracking-wider uppercase shrink-0">
                    OVERDUE
                  </span>
                </div>
              )}
              {/* Incomplete / Pending tests warning banner */}
              {selectedReport.pendingTests && selectedReport.pendingTests.length > 0 && (
                <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-amber-900 gap-3">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-amber-900">
                        Incomplete Lab Order — Waiting for Pending Test(s)
                      </p>
                      <p className="text-[11px] text-amber-700">
                        This combined report cannot be approved or finalized until all tests in order {selectedReport.requestId} are completed. Waiting for: <span className="font-semibold text-amber-950">{selectedReport.pendingTests.join(", ")}</span>.
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded text-[10px] font-extrabold bg-amber-600 text-white tracking-wider uppercase shrink-0">
                    WAITING FOR TESTS
                  </span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight md:max-lg:text-xl">
                    Quality Check - Review Results
                  </h1>
                  <p className="text-sm text-slate-500 mt-1 font-normal">
                    Review completed test results for quality assurance
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                  <span className="text-xs font-mono font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                    Report ID: {selectedReport.reportId}
                  </span>
                  <span className="text-xs font-mono font-semibold text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200">
                    Req: {selectedReport.requestId}
                  </span>
                </div>
              </div>
            </header>

            {/* Content Body */}
            <div className="p-8 space-y-6 max-w-7xl">
              {/* BEGIN: Sample Information Card */}
              <section
                className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm"
                data-purpose="sample-information"
              >
                <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase mb-5">
                  SAMPLE INFORMATION
                </h2>
                <div className="flex items-start justify-between gap-6">
                  {/* Information Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-16 flex-1 text-sm">
                    {/* Row 1 */}
                    <div className="flex items-baseline">
                      <span className="w-36 text-slate-500 font-normal shrink-0">
                        Barcode
                      </span>
                      <span className="font-semibold text-slate-900 font-mono flex items-center gap-2">
                        {getDisplayBarcode(selectedReport)}
                        {selectedReport.isWalkIn && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200 uppercase tracking-wide">
                            Walk-in
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-baseline">
                      <span className="w-36 text-slate-500 font-normal shrink-0">
                        Completed Date
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedReport.completedDate ||
                          selectedReport.generatedDate}
                      </span>
                    </div>
                    {/* Row 2 */}
                    <div className="flex items-baseline">
                      <span className="w-36 text-slate-500 font-normal shrink-0">
                        Patient Name
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedReport.patientName}{" "}
                        <span className="text-xs text-slate-400 font-mono">
                          ({selectedReport.patientId})
                        </span>
                      </span>
                    </div>
                    <div className="flex items-baseline">
                      <span className="w-36 text-slate-500 font-normal shrink-0">
                        Completed By
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedReport.completedBy ||
                          "Lab Technician"}
                      </span>
                    </div>
                    {/* Row 3 */}
                    <div className="flex items-baseline">
                      <span className="w-36 text-slate-500 font-normal shrink-0">
                        Sample Type
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedReport.sampleType || "Specimen"}
                      </span>
                    </div>
                    <div className="flex items-center">
                      <span className="w-36 text-slate-500 font-normal shrink-0">
                        Status
                      </span>
                      <span className="inline-flex items-center px-4 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Completed
                      </span>
                    </div>
                    {/* Row 4: Target Date */}
                    {selectedReport.targetDate && (
                      <div className="flex items-baseline">
                        <span className="w-36 text-slate-500 font-normal shrink-0">
                          Target Date
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className={`font-semibold ${isReportOverdue(selectedReport) ? "text-rose-700 font-bold" : "text-slate-900"}`}>
                            {selectedReport.targetDate}
                          </span>
                          {isReportOverdue(selectedReport) && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-600 text-white tracking-wide uppercase">
                              OVERDUE
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  {/* Patient Thumbnail Image */}
                  <div className="shrink-0 pl-4 hidden sm:block">
                    {selectedReport.patientAvatar ? (
                      <img
                        alt="Patient Avatar"
                        className="w-16 h-16 rounded-full object-cover shadow-sm ring-2 ring-slate-100"
                        src={selectedReport.patientAvatar}
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-full bg-[#E8F0FE] text-[#00488D] border border-blue-200/60 ring-2 ring-slate-100 flex items-center justify-center font-bold text-lg select-none">
                        {selectedReport.patientName ? selectedReport.patientName.slice(0, 2).toUpperCase() : "P"}
                      </div>
                    )}
                  </div>
                </div>
              </section>
              {/* END: Sample Information Card */}

              {/* BEGIN: Parameter Results Table */}
              <section
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm"
                data-purpose="test-parameters-table"
              >
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">
                      Test Parameter Analysis
                    </h3>
                    <p className="text-xs text-slate-400">
                      Panel: {selectedReport.testPanel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleApproveAllParameters}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Approve All Parameters
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                        <th className="py-3.5 px-6 font-semibold w-1/4" scope="col">
                          PARAMETER
                        </th>
                        <th
                          className="py-3.5 px-6 font-semibold border-l border-slate-100"
                          scope="col"
                        >
                          RESULT
                        </th>
                        <th
                          className="py-3.5 px-6 font-semibold border-l border-slate-100"
                          scope="col"
                        >
                          UNIT
                        </th>
                        <th
                          className="py-3.5 px-6 font-semibold border-l border-slate-100"
                          scope="col"
                        >
                          REFERENCE RANGE
                        </th>
                        <th
                          className="py-3.5 px-6 font-semibold border-l border-slate-100 text-center"
                          scope="col"
                        >
                          STATUS
                        </th>
                        <th
                          className="py-3.5 px-6 font-semibold border-l border-slate-100 text-center"
                          scope="col"
                        >
                          ACTION
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {currentParameters.map((p, idx) => {
                        const showSubheader = p.testName && (idx === 0 || currentParameters[idx - 1]?.testName !== p.testName);
                        return (
                          <React.Fragment key={p.id}>
                            {showSubheader && (
                              <tr className="bg-slate-100/90 font-bold text-slate-800 text-xs tracking-wider uppercase">
                                <td colSpan={6} className="py-2.5 px-6 border-y border-slate-200">
                                  <span className="inline-flex items-center gap-1.5 text-blue-700 font-bold">
                                    <FlaskConical className="w-3.5 h-3.5" />
                                    TEST: {p.testName}
                                  </span>
                                </td>
                              </tr>
                            )}
                            <tr
                              className="hover:bg-slate-50/70 transition-colors"
                            >
                              <td className="py-3 px-6 font-medium text-slate-900">
                                {p.parameter}
                              </td>
                              <td className="py-3 px-6 text-slate-500 font-medium border-l border-slate-100 font-mono">
                                {p.result}
                              </td>
                              <td className="py-3 px-6 text-slate-600 border-l border-slate-100">
                                {p.unit}
                              </td>
                              <td className="py-3 px-6 text-slate-600 border-l border-slate-100">
                                {p.referenceRange}
                              </td>
                              <td className="py-3 px-6 text-center border-l border-slate-100">
                                {p.status === "Normal" ? (
                                  <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium text-emerald-700 bg-emerald-50">
                                    Normal
                                  </span>
                                ) : p.status === "Critical" ? (
                                  <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium text-red-700 bg-red-50">
                                    Critical
                                  </span>
                                ) : (
                                  <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium text-amber-700 bg-amber-50">
                                    Abnormal
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-6 text-center border-l border-slate-100">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleParameterApproval(p.id)
                                  }
                                  className={`px-4 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                                    p.approved
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100"
                                      : "text-blue-600 border border-blue-200 hover:bg-blue-50"
                                  }`}
                                >
                                  {p.approved ? "Approved ✓" : "Approve"}
                                </button>
                              </td>
                            </tr>
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
              {/* END: Parameter Results Table */}

              {/* BEGIN: Review Controls & Decision Area */}
              <section
                className="pt-2"
                data-purpose="quality-check-form"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                  {/* Overall Decision Dropdown */}
                  <div>
                    <label
                      className="block text-sm font-semibold text-slate-900 mb-2.5"
                      htmlFor="overall-quality-check"
                    >
                      Overall Quality Check
                    </label>
                    <div className="relative">
                      <select
                        id="overall-quality-check"
                        value={overallDecision}
                        onChange={(e) =>
                          setOverallDecision(
                            e.target.value as
                              | "Approved"
                              | "Rejected"
                              | "Pending",
                          )
                        }
                        className={`w-full appearance-none bg-white border border-slate-200 rounded-lg px-4 py-3 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm cursor-pointer shadow-sm ${
                          overallDecision === "Approved"
                            ? "text-emerald-600"
                            : overallDecision === "Rejected"
                              ? "text-rose-600"
                              : "text-amber-600"
                        }`}
                      >
                        <option
                          className="text-emerald-600 font-semibold"
                          value="Approved"
                        >
                          Approved
                        </option>
                        <option
                          className="text-rose-600 font-semibold"
                          value="Rejected"
                        >
                          Rejected
                        </option>
                        <option
                          className="text-amber-600 font-semibold"
                          value="Pending"
                        >
                          Pending Review
                        </option>
                      </select>
                      {/* Custom Dropdown Arrow */}
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400">
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <path
                            d="M19 9l-7 7-7-7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Comments Text Box */}
                  <div>
                    <label
                      className="block text-sm font-semibold text-slate-900 mb-2.5"
                      htmlFor="review-comments"
                    >
                      Comments (Optional)
                    </label>
                    <textarea
                      id="review-comments"
                      value={reviewComments}
                      onChange={(e) => setReviewComments(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg p-3.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent shadow-sm resize-none"
                      placeholder="Enter comments..."
                      rows={4}
                    />
                  </div>
                </div>

                {/* Submit Review Action Button */}
                <div className="flex flex-wrap justify-end items-center gap-3 pt-6">
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubmitReview(false)}
                    className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2.5 rounded-lg shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 text-sm cursor-pointer"
                  >
                    <svg
                      className="w-4 h-4 stroke-[2.5]"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M5 13l4 4L19 7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>Submit Review</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubmitReview(true)}
                    disabled={!canApproveReport(selectedReport)}
                    className={`inline-flex items-center gap-2 font-medium px-6 py-2.5 rounded-lg shadow-sm transition-all text-sm ${
                      !canApproveReport(selectedReport)
                        ? "bg-slate-300 text-slate-500 cursor-not-allowed opacity-70"
                        : "bg-[#12a136] hover:bg-[#0f8b2e] text-white focus:outline-none focus:ring-2 focus:ring-[#12a136] cursor-pointer"
                    }`}
                    title={
                      Boolean(selectedReport.pendingTests && selectedReport.pendingTests.length > 0)
                        ? `Cannot approve: waiting for ${selectedReport.pendingTests?.join(", ")}`
                        : isLabTech && !selectedReport.isWalkIn
                        ? "Lab Technicians can only approve walk-in orders. Doctor-referred orders require clinician approval."
                        : !canApproveReport(selectedReport)
                        ? "Only authorized Doctors, Administrators, or Lab Technicians (walk-in) can approve reports"
                        : "Proceed to Approve & Sign"
                    }
                  >
                    <span>Proceed to Approve &amp; Sign</span>
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M14 5l7 7m0 0l-7 7m7-7H3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </section>
              {/* END: Review Controls & Decision Area */}
            </div>
          </main>
        ) : (
          /* ========================================================================= */
          /* BEGIN: Table & Catalog View                                              */
          /* ========================================================================= */
          <>
            {/* TopNavbar */}
            <header
              className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-8 py-4 flex items-center justify-between"
              data-purpose="dashboard-header"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0b4a8b]">
                  <svg className="w-5 h-5 stroke-[2]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                  </svg>
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900 tracking-tight">Report Generation</h1>
                  <p className="text-xs text-slate-500">Review test findings, approve diagnoses and print reports</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <LabNotificationBell size="md" />
                <UserProfileDropdown
                  userName={displayName}
                  userSubtext={displayRole}
                  onLogout={handleLogout}
                  profilePath="/lab/profile"
                  hideNotifications
                />
              </div>
            </header>

            {/* DashboardBody */}
            <main className="flex-1 p-8 lg:p-10 space-y-8 max-w-[1600px] w-full mx-auto">
              {/* Key Performance Indicators - Admin Dashboard Style Scrollable Track */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2 px-1">
                  <div>
                    <h2 className="text-base font-bold text-[#1c1e21] tracking-tight">Key Performance Indicators</h2>
                    <p className="text-xs text-[#70747c]">Real-time diagnostic report status and certification metrics</p>
                  </div>
                </div>

                <div className="relative">
                  {canScrollLeft && (
                    <button
                      type="button"
                      onClick={() => handleKpiScroll("left")}
                      aria-label="Scroll left"
                      className="absolute -left-3 top-[calc(50%-16px)] w-8 h-8 rounded-full bg-white border border-[#e6e7eb] shadow-[0_2px_8px_rgba(0,0,0,0.08)] flex items-center justify-center cursor-pointer z-10 transition-all duration-150 hover:bg-[#fafafa] hover:scale-105 text-[#1c1e21]"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}

                  <div
                    className={`absolute left-0 top-0 bottom-2 w-12 pointer-events-none z-[2] transition-opacity duration-200 bg-gradient-to-r from-[#f8fafc] to-transparent ${
                      canScrollLeft ? "opacity-100" : "opacity-0"
                    }`}
                  />

                  <div
                    ref={trackRef}
                    className="flex gap-[14px] overflow-x-auto scroll-smooth py-[6px] px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {kpiCards.map((card) => (
                      <div
                        key={card.id}
                        onClick={card.onClick}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            card.onClick?.();
                          }
                        }}
                        style={{
                          background: card.bg,
                          border: card.isActive ? `2.5px solid ${card.valueColor}` : "2.5px solid transparent",
                          boxShadow: card.isActive
                            ? `0 0 0 1px ${card.valueColor}20, 0 6px 18px ${card.valueColor}28`
                            : "0 2px 10px rgba(0,0,0,0.06)",
                        }}
                        className="flex-[0_0_206px] min-w-[206px] rounded-[12px] p-[14px_16px] flex flex-col gap-[10px] cursor-pointer transition-all duration-200 select-none hover:-translate-y-[2px] hover:shadow-[0_6px_20px_rgba(0,0,0,0.10)]"
                      >
                        <div className="flex items-center justify-between">
                          <div
                            style={{ background: card.iconBg }}
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-sm"
                          >
                            {card.icon}
                          </div>
                          {card.tag && (
                            <span
                              style={{ color: card.valueColor }}
                              className="text-[11px] font-bold px-[7px] py-[2px] rounded-full tracking-[-0.2px] bg-white/60 shadow-sm inline-flex items-center gap-1"
                            >
                              <span>{card.tag}</span>
                            </span>
                          )}
                        </div>

                        <div
                          style={{ color: card.valueColor }}
                          className="text-[26px] font-extrabold leading-[1.05] tracking-[-0.6px]"
                        >
                          {card.value}
                        </div>

                        <div className="flex flex-col gap-[2px] min-w-0">
                          <span
                            style={{ color: card.valueColor }}
                            className="text-[12.5px] font-bold tracking-tight truncate"
                          >
                            {card.label}
                          </span>
                          <span
                            style={{ color: card.valueColor, opacity: 0.75 }}
                            className="text-[11px] font-medium truncate"
                          >
                            {card.subLabel}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div
                    className={`absolute right-0 top-0 bottom-2 w-12 pointer-events-none z-[2] transition-opacity duration-200 bg-gradient-to-l from-[#f8fafc] to-transparent ${
                      canScrollRight ? "opacity-100" : "opacity-0"
                    }`}
                  />

                  {canScrollRight && (
                    <button
                      type="button"
                      onClick={() => handleKpiScroll("right")}
                      aria-label="Scroll right"
                      className="absolute -right-3 top-[calc(50%-16px)] w-8 h-8 rounded-full bg-white border border-[#e6e7eb] shadow-[0_2px_8px_rgba(0,0,0,0.08)] flex items-center justify-center cursor-pointer z-10 transition-all duration-150 hover:bg-[#fafafa] hover:scale-105 text-[#1c1e21]"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* TableContainerCard */}
              {/* BEGIN: MainContainer */}
              <section
                className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden"
                data-purpose="report-generation-card"
              >
                {/* BEGIN: HeaderSection */}
                <header
                  className="px-8 pt-7 pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  data-purpose="table-controls"
                >
                  {/* Title */}
                  <h1
                    className="text-2xl font-bold text-slate-800 tracking-tight"
                    data-purpose="page-title"
                  >
                    Report Generation Details
                  </h1>
                  {/* Top Right Actions: Search and Filter */}
                  <div
                    className="flex items-center gap-3 w-full md:w-auto"
                    data-purpose="search-and-filter-group"
                  >
                    {/* Search Input Container */}
                    <div
                      className="relative flex-1 md:w-80"
                      data-purpose="search-input-wrapper"
                    >
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                        <svg
                          className="w-4 h-4 text-slate-600"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <path
                            d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                      <input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 bg-white text-sm text-slate-800 placeholder-slate-400 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500 focus:ring-1 focus:ring-slate-500 transition-colors"
                        placeholder="Search Patient, Barcode, Doctor..."
                        type="text"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M6 18L18 6M6 6l12 12"
                            />
                          </svg>
                        </button>
                      )}
                    </div>

                    {/* Filter Button */}
                    <div className="relative shrink-0">
                      <button
                        onClick={() => setIsFilterDropdownOpen((prev) => !prev)}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                          statusFilter !== "ALL"
                            ? "border-blue-500 bg-blue-50 text-blue-700"
                            : "border-slate-300 text-slate-700"
                        }`}
                        data-purpose="filter-trigger"
                        type="button"
                      >
                        <svg
                          className="w-4 h-4 text-slate-600"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                        >
                          <path
                            d="M3 6h18M6 12h12M9 18h6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span>
                          {statusFilter === "ALL" ? "Filter" : statusFilter}
                        </span>
                      </button>

                      {isFilterDropdownOpen && (
                        <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1.5 text-[13px]">
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter("ALL");
                              setIsFilterDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                              statusFilter === "ALL"
                                ? "font-semibold text-blue-600 bg-blue-50/50"
                                : "text-slate-700"
                            }`}
                          >
                            <span>All Statuses</span>
                            {statusFilter === "ALL" && <span>✓</span>}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter("GENERATED");
                              setIsFilterDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                              statusFilter === "GENERATED"
                                ? "font-semibold text-[#15803d] bg-green-50/50"
                                : "text-slate-700"
                            }`}
                          >
                            <span>Generated ({generatedCount})</span>
                            {statusFilter === "GENERATED" && <span>✓</span>}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter("REVIEWED");
                              setIsFilterDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                              statusFilter === "REVIEWED"
                                ? "font-semibold text-blue-700 bg-blue-50/50"
                                : "text-slate-700"
                            }`}
                          >
                            <span>Reviewed ({reviewedCount})</span>
                            {statusFilter === "REVIEWED" && <span>✓</span>}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter("UNDER_REVIEW");
                              setIsFilterDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                              statusFilter === "UNDER_REVIEW"
                                ? "font-semibold text-[#715e17] bg-[#faecc5]/30"
                                : "text-slate-700"
                            }`}
                          >
                            <span>Under Review ({reviewCount})</span>
                            {statusFilter === "UNDER_REVIEW" && <span>✓</span>}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter("CRITICAL");
                              setIsFilterDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                              statusFilter === "CRITICAL"
                                ? "font-semibold text-[#b91c1c] bg-red-50/50"
                                : "text-slate-700"
                            }`}
                          >
                            <span>Critical ({criticalCount})</span>
                            {statusFilter === "CRITICAL" && <span>✓</span>}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter("DRAFT");
                              setIsFilterDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                              statusFilter === "DRAFT"
                                ? "font-semibold text-slate-700 bg-slate-100"
                                : "text-slate-700"
                            }`}
                          >
                            <span>Draft ({draftCount})</span>
                            {statusFilter === "DRAFT" && <span>✓</span>}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </header>
                {/* END: HeaderSection */}

                {/* BEGIN: TableContent */}
                <div
                  className="overflow-x-auto w-full"
                  data-purpose="table-scroll-container"
                >
                  <table
                    className="w-full border-collapse text-left"
                    id="reports-catalog-table"
                  >
                    <thead>
                      <tr className="bg-[#f8fafc] border-y border-slate-200/90 text-[13px] font-bold text-slate-600 tracking-wider">
                        <th className="py-5 px-8 font-bold" scope="col">
                          BARCODE
                        </th>
                        <th className="py-5 px-6 font-bold" scope="col">
                          PATIENT NAME
                        </th>
                        <th className="py-5 px-6 font-bold" scope="col">
                          DOCTOR
                        </th>
                        <th className="py-5 px-6 font-bold" scope="col">
                          TEST PANEL &amp; FINDINGS
                        </th>
                        <th
                          className="py-5 px-6 font-bold text-center"
                          scope="col"
                        >
                          DATE GENERATED
                        </th>
                        <th
                          className="py-5 px-8 font-bold text-center"
                          scope="col"
                        >
                          STATUS
                        </th>
                        <th
                          className="py-5 px-4 font-bold text-center"
                          scope="col"
                        >
                          ACTION
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[14px] text-slate-600">
                      {filteredReports.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-10 text-center text-slate-400 text-sm"
                          >
                            No diagnostic reports found matching your search.
                          </td>
                        </tr>
                      ) : (
                        filteredReports.map((r) => {
                          const isOverdue = isReportOverdue(r);
                          return (
                            <tr
                              key={r.id}
                              onClick={() => {
                                if (r.status === "REVIEWED") {
                                  handleOpenApproveResults(r);
                                } else if (r.status === "GENERATED") {
                                  handleOpenDeliveredStatus(r);
                                } else {
                                  handleOpenQualityCheck(r);
                                }
                              }}
                              className={`transition-colors cursor-pointer ${
                                isOverdue
                                  ? "bg-rose-50/40 hover:bg-rose-50/70 border-l-4 border-l-rose-500"
                                  : "hover:bg-slate-50/60"
                              }`}
                            >
                              <td className="py-5 px-8 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-slate-900 text-sm font-semibold">
                                    {getDisplayBarcode(r)}
                                  </span>
                                  {r.isWalkIn && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200 uppercase tracking-wide">
                                      WALK-IN
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-5 px-6 whitespace-nowrap">
                                <span className="font-semibold text-slate-900 block">
                                  {r.patientName}
                                </span>
                                <span className="text-[11px] text-slate-400 font-mono">
                                  {r.patientPid || r.patientId}
                                </span>
                              </td>
                              <td className="py-5 px-6 text-slate-700 font-normal text-xs whitespace-nowrap">
                                {r.doctorName}
                              </td>
                              <td className="py-5 px-6 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-slate-800 block">
                                    {r.testPanel}
                                  </span>
                                  {r.isCombined && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200 tracking-wide uppercase">
                                      COMBINED ({r.testNames?.length || 2} TESTS)
                                    </span>
                                  )}
                                  {r.pendingTests && r.pendingTests.length > 0 && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-amber-500 text-white tracking-wide uppercase">
                                      WAITING ({r.pendingTests.length} PENDING)
                                    </span>
                                  )}
                                  {isOverdue && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-600 text-white tracking-wide uppercase">
                                      OVERDUE
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                                  {r.sampleType && <span>{r.sampleType}</span>}
                                  {r.targetDate && (
                                    <span className={`font-semibold ${isOverdue ? "text-rose-700" : "text-slate-500"}`}>
                                      · Target: {r.targetDate}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-500 block truncate max-w-xs mt-0.5">
                                  {r.findingsSummary}
                                </span>
                              </td>
                            <td className="py-5 px-6 text-center text-slate-600 font-normal whitespace-nowrap">
                              {r.generatedDate}
                            </td>
                            <td className="py-5 px-8 text-center whitespace-nowrap">
                              {r.status === "GENERATED" ? (
                                <span className="inline-block px-4 py-1.5 rounded-full text-xs font-bold tracking-wider bg-[#bbf7d0] text-[#15803d]">
                                  GENERATED
                                </span>
                              ) : r.status === "REVIEWED" ? (
                                <span className="inline-block px-4 py-1.5 rounded-full text-xs font-bold tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                                  REVIEWED
                                </span>
                              ) : r.status === "UNDER_REVIEW" ? (
                                <span className="inline-block px-4 py-1.5 rounded-full text-xs font-bold tracking-wider bg-[#faecc5] text-[#715e17]">
                                  UNDER REVIEW
                                </span>
                              ) : r.status === "CRITICAL" ? (
                                <span className="inline-block px-4 py-1.5 rounded-full text-xs font-bold tracking-wider bg-[#fee2e2] text-[#991b1b]">
                                  CRITICAL
                                </span>
                              ) : (
                                <span className="inline-block px-4 py-1.5 rounded-full text-xs font-bold tracking-wider bg-slate-200 text-slate-700">
                                  DRAFT
                                </span>
                              )}
                            </td>
                            <td className="py-5 px-4 text-center whitespace-nowrap">
                              {r.pendingTests && r.pendingTests.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenQualityCheck(r);
                                  }}
                                  className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                                  title={`Waiting for: ${r.pendingTests.join(", ")}`}
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Waiting for Tests</span>
                                </button>
                              ) : r.status === "REVIEWED" ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenApproveResults(r);
                                  }}
                                  className="px-4 py-1.5 bg-[#12a136] hover:bg-[#0f8b2e] text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                                >
                                  <svg
                                    className="w-3.5 h-3.5 stroke-[2.2]"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
                                    />
                                  </svg>
                                  Approve &amp; Sign
                                </button>
                              ) : r.status === "GENERATED" ? (
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenDeliveredStatus(r);
                                    }}
                                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#16a34a] border border-emerald-200 text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                                    title="View Delivered Status"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>View Report</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenPreview(r, "table");
                                    }}
                                    className="p-1.5 bg-blue-50 hover:bg-blue-100 text-[#0b4a8b] border border-blue-200 text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
                                    title="Preview Report Document"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDownloadReportPdf(r);
                                    }}
                                    className="p-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
                                    title="Download PDF"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenQualityCheck(r);
                                  }}
                                  className="px-4 py-1.5 bg-[#0b57a4] hover:bg-[#094c94] text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                                >
                                  <svg
                                    className="w-3.5 h-3.5 stroke-[2.2]"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                    />
                                  </svg>
                                  QC Review
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                    </tbody>
                  </table>
                </div>
                {/* END: TableContent */}
              </section>
            </main>
          </>
        )}
      </div>
    </div>
  );
}
