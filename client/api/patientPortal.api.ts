import API from "./axios";

export interface PatientProfile {
  patient_id: string;
  patient_first_name: string;
  patient_middle_name: string | null;
  patient_last_name: string | null;
  full_name: string;
  patient_dob: string | null;
  patient_age: number | null;
  patient_gender: string | null;
  patient_blood_group: string | null;
  patient_primary_mobile: string | null;
  patient_alternate_mobile: string | null;
  patient_email: string | null;
  patient_address: string | null;
  patient_area: string | null;
  patient_district: string | null;
  patient_state: string | null;
  patient_pincode: number | null;
  emergency_contact_name: string | null;
  emergency_contact_relation: string | null;
  emergency_contact_number: string | null;
  branch_id: string | null;
  branch_name: string | null;
  created_at: string | null;
}

export interface PatientDashboardData {
  patient_id: string;
  patient_name: string;
  metrics: {
    total_tests: number;
    tests_in_progress: number;
    completed_tests: number;
    approved_reports: number;
  };
  recent_orders: Array<{
    lab_order_id: string;
    created_at: string;
    order_status: string;
    tests: Array<{
      lab_order_item_id: string;
      test_name: string;
      category_name: string | null;
      item_status: string;
    }>;
  }>;
  recent_reports: Array<{
    lab_report_id: string;
    lab_order_id: string;
    approved_datetime: string | null;
    report_status: string;
    test_names: string[];
    has_pdf: boolean;
  }>;
  recent_notifications: Array<{
    notification_id: string;
    title: string;
    message: string;
    event_type: string;
    created_at: string;
    is_read: boolean;
  }>;
}

export interface PatientLabTestItem {
  lab_order_id: string;
  lab_order_item_id: string;
  order_date: string;
  test_name: string;
  test_category: string;
  sample_type: string | null;
  barcode: string | null;
  status: string;
  sample_status: string | null;
  branch_name: string | null;
  expected_date: string | null;
}

export interface PatientTestMilestone {
  order_id: string;
  item_id: string;
  test_name: string;
  current_stage: string;
  stage_index: number;
  milestones: Array<{
    stage: string;
    label: string;
    completed: boolean;
    current: boolean;
    date: string | null;
  }>;
}

export interface PatientReportItem {
  lab_report_id: string;
  lab_order_id: string;
  test_names: string[];
  report_date: string;
  approved_date: string | null;
  approved_by: string | null;
  report_status: string;
  has_pdf: boolean;
}

export interface PatientNotificationItem {
  notification_id: string;
  title: string;
  message: string;
  event_type: string;
  reference_id: string | null;
  is_read: boolean;
  created_at: string;
}

export const patientPortalApi = {
  getDashboard: async () => {
    const res = await API.get<{ success: boolean; data: PatientDashboardData }>("/patient/dashboard");
    return res.data;
  },

  getProfile: async () => {
    const res = await API.get<{ success: boolean; data: PatientProfile }>("/patient/profile");
    return res.data;
  },

  updateProfile: async (data: Partial<PatientProfile>) => {
    const res = await API.put<{ success: boolean; message: string }>("/patient/profile", data);
    return res.data;
  },

  getLabTests: async (params?: { search?: string; status?: string }) => {
    const res = await API.get<{ success: boolean; data: PatientLabTestItem[] }>("/patient/lab-tests", { params });
    return res.data;
  },

  getTestStatus: async () => {
    const res = await API.get<{ success: boolean; data: PatientTestMilestone[] }>("/patient/test-status");
    return res.data;
  },

  getReports: async () => {
    const res = await API.get<{ success: boolean; data: PatientReportItem[] }>("/patient/reports");
    return res.data;
  },

  viewReportPdf: async (reportId: string) => {
    const res = await API.get<{ success: boolean; data: { reportId: string; orderId: string; pdfBase64: string } }>(
      `/patient/reports/${encodeURIComponent(reportId)}/view`
    );
    return res.data;
  },

  getReportPdfBlob: async (reportId: string): Promise<Blob> => {
    const res = await API.get(`/patient/reports/${encodeURIComponent(reportId)}/download`, {
      params: { disposition: "inline" },
      responseType: "blob",
    });
    return new Blob([res.data], { type: "application/pdf" });
  },

  downloadReportPdfUrl: (reportId: string) => {
    return `/api/patient/reports/${encodeURIComponent(reportId)}/download`;
  },

  getNotifications: async () => {
    const res = await API.get<{ success: boolean; data: { notifications: PatientNotificationItem[]; unreadCount: number } }>(
      "/patient/notifications"
    );
    return res.data;
  },

  markNotificationRead: async (notificationId: string) => {
    const res = await API.put<{ success: boolean; message: string }>(
      `/patient/notifications/${encodeURIComponent(notificationId)}/read`
    );
    return res.data;
  },

  markAllNotificationsRead: async () => {
    const res = await API.put<{ success: boolean; message: string }>("/patient/notifications/mark-all-read");
    return res.data;
  },

  requestPasswordSetup: async (identifier: string, mode?: string) => {
    const res = await API.post<{
      success: boolean;
      message: string;
      isAlreadyActive?: boolean;
      emailMasked?: string | null;
      patientId?: string;
    }>("/auth/patient/setup-password-request", { identifier, mode });
    return res.data;
  },

  verifyToken: async (data: { identifier: string; token: string }) => {
    const res = await API.post<{ success: boolean; message: string }>("/auth/patient/verify-token", data);
    return res.data;
  },

  setupPassword: async (data: { identifier: string; token: string; newPassword: string }) => {
    const res = await API.post<{ success: boolean; message: string }>("/auth/patient/setup-password", data);
    return res.data;
  },
};
