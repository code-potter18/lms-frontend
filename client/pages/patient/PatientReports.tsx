import React, { useEffect, useState, useRef } from "react";
import {
  FileText,
  Download,
  Eye,
  CheckCircle2,
  Calendar,
  AlertCircle,
  Loader2,
  X,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { patientPortalApi, PatientReportItem } from "@/api/patientPortal.api";
import { pdfBase64ToBlob } from "@/utils/labReportPdf";

export default function PatientReports() {
  const [reports, setReports] = useState<PatientReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal preview state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewPdfSrc, setPreviewPdfSrc] = useState<string | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  // Ref tracking the active Object URL to avoid memory leaks
  const activeBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    fetchReports();
    return () => {
      // Clean up object URL when component unmounts
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
    };
  }, []);

  const fetchReports = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await patientPortalApi.getReports();
      if (res.success && res.data) {
        setReports(res.data);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  const handleClosePreview = () => {
    setPreviewOpen(false);
    setPreviewPdfSrc(null);
    setSelectedReportId(null);
    setPreviewError(null);
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
  };

  const handleViewPdf = async (reportId: string) => {
    try {
      setSelectedReportId(reportId);
      setPreviewOpen(true);
      setPreviewLoading(true);
      setPreviewError(null);
      setPreviewPdfSrc(null);

      // Revoke any previous preview blob URL
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }

      let blob: Blob;
      try {
        blob = await patientPortalApi.getReportPdfBlob(reportId);
      } catch (downloadErr: any) {
        // Fallback to viewReportPdf base64 decoding if download endpoint has an issue
        const res = await patientPortalApi.viewReportPdf(reportId);
        if (res.success && res.data?.pdfBase64) {
          blob = pdfBase64ToBlob(res.data.pdfBase64);
        } else {
          throw downloadErr;
        }
      }

      if (!blob || blob.size === 0) {
        throw new Error("Report PDF data is empty or unavailable.");
      }

      const objectUrl = URL.createObjectURL(blob);
      activeBlobUrlRef.current = objectUrl;
      setPreviewPdfSrc(objectUrl);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || "Could not load report PDF.";
      setPreviewError(msg);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadPdf = async (reportId: string) => {
    try {
      // If the report is currently previewed and has a valid blob URL, reuse it
      if (selectedReportId === reportId && activeBlobUrlRef.current) {
        const a = document.createElement("a");
        a.href = activeBlobUrlRef.current;
        a.download = `LabReport-${reportId}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }

      let blob: Blob;
      try {
        blob = await patientPortalApi.getReportPdfBlob(reportId);
      } catch {
        const res = await patientPortalApi.viewReportPdf(reportId);
        if (res.success && res.data?.pdfBase64) {
          blob = pdfBase64ToBlob(res.data.pdfBase64);
        } else {
          throw new Error("Report PDF data is unavailable.");
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `LabReport-${reportId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err: any) {
      alert("Failed to download PDF: " + (err.response?.data?.message || err.message));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Approved Lab Reports</h1>
        <p className="text-sm text-slate-500 mt-1">
          Access and download your official, verified laboratory diagnostic reports signed off by our clinical pathologist.
        </p>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#00488D]" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 flex items-center gap-3">
          <AlertCircle size={20} className="text-red-600 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FileText size={40} className="mx-auto text-slate-300" />
          <h3 className="mt-3 font-bold text-slate-700">No approved reports available</h3>
          <p className="text-xs text-slate-400 mt-1">
            Reports will appear here once medical QC review is completed and approved by the doctor.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <div
              key={report.lab_report_id}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#00488D]">
                      {report.lab_report_id}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      <CheckCircle2 size={12} /> {report.report_status}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      Order #{report.lab_order_id}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-bold text-base text-slate-900">
                      {report.test_names.join(" + ")}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Consolidated Diagnostic Report &bull; Verified by {report.approved_by || "Pathologist"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                    <div className="flex items-center gap-1">
                      <Calendar size={13} />
                      <span>
                        Approved on:{" "}
                        {report.approved_date
                          ? new Date(report.approved_date).toLocaleDateString()
                          : "N/A"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2.5 pt-2 md:pt-0">
                  <Button
                    variant="outline"
                    onClick={() => handleViewPdf(report.lab_report_id)}
                    className="gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#00488D]"
                  >
                    <Eye size={14} />
                    View Report
                  </Button>

                  <Button
                    onClick={() => handleDownloadPdf(report.lab_report_id)}
                    className="gap-1.5 text-xs font-semibold bg-[#00488D] hover:bg-[#003870] text-white"
                  >
                    <Download size={14} />
                    Download PDF
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PDF Modal Preview */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="relative w-full max-w-5xl h-[85vh] rounded-2xl bg-white shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-[#00488D]" />
                <span className="font-bold text-slate-800 text-sm">
                  Report Preview: {selectedReportId}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {previewPdfSrc && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.open(previewPdfSrc, "_blank")}
                    className="gap-1 text-xs text-slate-700"
                    title="Open in new window"
                  >
                    <ExternalLink size={13} /> Open
                  </Button>
                )}
                {selectedReportId && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDownloadPdf(selectedReportId)}
                    className="gap-1 text-xs text-slate-700"
                  >
                    <Download size={13} /> Download
                  </Button>
                )}
                <button
                  type="button"
                  onClick={handleClosePreview}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 bg-slate-100 flex items-center justify-center p-2 overflow-hidden">
              {previewLoading ? (
                <div className="flex flex-col items-center gap-2 text-slate-500">
                  <Loader2 className="h-8 w-8 animate-spin text-[#00488D]" />
                  <p className="text-xs">Preparing document...</p>
                </div>
              ) : previewError ? (
                <div className="flex flex-col items-center gap-3 text-red-600 p-8 text-center max-w-md">
                  <AlertCircle className="h-10 w-10 text-red-500" />
                  <p className="font-semibold text-sm">{previewError}</p>
                  {selectedReportId && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleViewPdf(selectedReportId)}
                      className="mt-2 text-xs"
                    >
                      Retry
                    </Button>
                  )}
                </div>
              ) : previewPdfSrc ? (
                <iframe
                  src={previewPdfSrc}
                  title={`Lab Report Preview - ${selectedReportId}`}
                  className="w-full h-full rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <p className="text-sm text-slate-500">Could not render PDF preview.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
