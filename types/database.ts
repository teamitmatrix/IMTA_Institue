/**
 * Supabase database types — hand-written to match supabase/migrations.
 * After linking the project, regenerate and diff:
 *   npx supabase gen types typescript --project-id <id> > types/database.ts
 */

import type { ApplicationStatus, PaymentMethod, PriceCurrency, ProgramSlug, Region } from "@/types/enrollment";

type SubmissionStatus = "new" | "contacted" | "enrolled" | "closed" | "spam";
type LearnerStatus = "student" | "professional";
type EnrollmentStatus = "upcoming" | "open" | "waitlist" | "closed";
type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamps = { created_at: string; updated_at: string };

type CourseRow = {
  slug: string;
  name: string;
  category: string;
  is_flagship: boolean;
  description: string;
  duration: string;
  live_sessions: number | null;
  session_length: string | null;
  schedule: string | null;
  level: string | null;
  experience: string | null;
  designed_for: string | null;
  sort_order: number;
  is_published: boolean;
} & Timestamps;

type CohortRow = {
  id: string;
  course_slug: string;
  label: string | null;
  start_date: string | null;
  end_date: string | null;
  session_times: string | null;
  time_zone: string | null;
  fee_amount: number | null;
  fee_currency: string;
  seats: number | null;
  enrollment_status: EnrollmentStatus;
  is_published: boolean;
} & Timestamps;

type SiteSettingRow = {
  key: string;
  value: Json;
  is_public: boolean;
  description: string | null;
  updated_at: string;
};

type LegacyApplicationRow = {
  id: string;
  full_name: string;
  email: string;
  role_title: string;
  course_slug: string;
  country_code: string;
  learner_status: LearnerStatus;
  message: string | null;
  status: SubmissionStatus;
  submission_count: number;
  source_path: string | null;
  user_agent: string | null;
  ip_hash: string | null;
} & Timestamps;

type StaffRole = "admin" | "coordinator";

type StaffMemberRow = { email: string; role: StaffRole; is_active: boolean; created_at: string };

type ProgramRow = {
  id: string;
  slug: ProgramSlug;
  cohort: number;
  is_current: boolean;
  name: string;
  schedule_text: string | null;
  start_date: string;
  end_date: string | null;
  seat_limit: number | null;
  scholarship_limit: number;
  prices: Json;
  early_bird_ends_at: string | null;
  is_open: boolean;
} & Timestamps;

type DiscountCodeRow = {
  code: string;
  kind: "group" | "referral";
  program_id: string | null;
  type: "group_price" | "percent" | "amount";
  value: number | null;
  currency: PriceCurrency | null;
  max_uses: number | null;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
};

type PaymentAccountRow = {
  id: string;
  method: "bank" | "jazzcash" | "easypaisa";
  account_title: string;
  account_number: string;
  bank_name: string | null;
  instructions: string | null;
  receiver_names: string[];
  receiver_last4: string[];
  is_active: boolean;
} & Timestamps;

type ApplicationRow = {
  id: string;
  public_ref: string;
  token: string;
  welcome_token: string;
  program_id: string;
  full_name: string;
  email: string;
  whatsapp_e164: string;
  country_code: string;
  region: Region;
  profile_type: string | null;
  role_company: string | null;
  university: string | null;
  student_proof_type: "email" | "id_upload" | null;
  student_id_path: string | null;
  is_scholarship: boolean;
  scholarship_reference: string | null;
  scholarship_note: string | null;
  payment_method: PaymentMethod;
  price_amount: number;
  price_currency: PriceCurrency;
  discount_code: string | null;
  status: ApplicationStatus;
  submitted_at: string | null;
  reminder_sent_at: string | null;
  status_changed_at: string;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  source: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  consent_terms: boolean;
  consent_whatsapp_updates: boolean;
  source_path: string | null;
  user_agent: string | null;
  ip_hash: string | null;
  confirmed_at: string | null;
} & Timestamps;

type PaymentProofRow = {
  id: string;
  application_id: string;
  file_path: string | null;
  file_hash: string | null;
  extracted: Json;
  flags: string[];
  uploaded_at: string;
  processed_at: string | null;
  file_deleted_at: string | null;
};

type StripeEventRow = {
  event_id: string;
  application_id: string | null;
  type: string;
  payload: Json;
  received_at: string;
  processed_at: string | null;
};

type MessageRow = {
  id: string;
  application_id: string | null;
  corporate_inquiry_id: string | null;
  audience: "student" | "admin";
  channel: "whatsapp" | "email";
  template: string;
  recipient: string | null;
  subject: string | null;
  body: string | null;
  parameters: string[];
  status: "queued" | "sent" | "delivered" | "failed";
  attempts: number;
  provider_id: string | null;
  error: string | null;
  dedupe_key: string | null;
  created_at: string;
  sent_at: string | null;
};

type StatusLogRow = {
  id: number;
  application_id: string;
  from_status: ApplicationStatus | null;
  to_status: ApplicationStatus;
  actor: string;
  reason: string | null;
  at: string;
};

type SessionRow = {
  id: string;
  program_id: string;
  type: "orientation" | "class";
  number: number;
  title: string;
  starts_at: string;
  duration_minutes: number;
  zoom_meeting_id: string | null;
  recording_url: string | null;
  homework_text: string | null;
  homework_due_at: string | null;
} & Timestamps;

type StaffLogRow = {
  id: number;
  actor: string;
  action: string;
  detail: string | null;
  application_id: string | null;
  at: string;
};

type TeacherRow = {
  id: string;
  full_name: string;
  email: string | null;
  whatsapp_e164: string | null;
  expertise: string | null;
  availability: string | null;
  is_available: boolean;
  max_students: number | null;
  notes: string | null;
  is_active: boolean;
} & Timestamps;

type TeacherProgramRow = { teacher_id: string; program_id: string };

type TeacherAssignmentRow = { application_id: string; teacher_id: string; assigned_by: string; assigned_at: string };

type CorporateInquiryRow = {
  id: string;
  company_name: string;
  contact_name: string | null;
  work_email: string;
  job_title: string | null;
  country_code: string;
  /** Old form only (with training_interests). */
  company_size: string | null;
  training_interests: string[] | null;
  delivery_preference: string;
  team_size: "1-10" | "11-50" | "51-200" | "200+" | null;
  timeline: string | null;
  source: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  tag: string;
  message: string | null;
  status: SubmissionStatus;
  submission_count: number;
  source_path: string | null;
  user_agent: string | null;
  ip_hash: string | null;
} & Timestamps;

type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

type Table<Row, InsertOptional extends keyof Row> = {
  Row: Row;
  Insert: Optional<Row, InsertOptional>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      courses: Table<CourseRow, "is_flagship" | "sort_order" | "is_published" | "created_at" | "updated_at" | "live_sessions" | "session_length" | "schedule" | "level" | "experience" | "designed_for">;
      cohort_information: Table<CohortRow, "id" | "label" | "start_date" | "end_date" | "session_times" | "time_zone" | "fee_amount" | "fee_currency" | "seats" | "enrollment_status" | "is_published" | "created_at" | "updated_at">;
      site_settings: Table<SiteSettingRow, "value" | "is_public" | "description" | "updated_at">;
      staff_members: Table<StaffMemberRow, "is_active" | "created_at">;
      programs: Table<ProgramRow, "id" | "cohort" | "is_current" | "schedule_text" | "end_date" | "seat_limit" | "scholarship_limit" | "early_bird_ends_at" | "is_open" | "created_at" | "updated_at">;
      discount_codes: Table<DiscountCodeRow, "program_id" | "value" | "currency" | "max_uses" | "expires_at" | "is_active" | "created_at">;
      payment_accounts: Table<PaymentAccountRow, "id" | "bank_name" | "instructions" | "receiver_names" | "receiver_last4" | "is_active" | "created_at" | "updated_at">;
      /** Create with create_application(); change status with transition_application(). */
      applications: Table<ApplicationRow, never>;
      payment_proofs: Table<PaymentProofRow, "id" | "file_path" | "file_hash" | "extracted" | "flags" | "uploaded_at" | "processed_at" | "file_deleted_at">;
      stripe_events: Table<StripeEventRow, "application_id" | "received_at" | "processed_at">;
      messages: Table<MessageRow, "id" | "application_id" | "corporate_inquiry_id" | "audience" | "recipient" | "subject" | "body" | "parameters" | "status" | "attempts" | "provider_id" | "error" | "dedupe_key" | "created_at" | "sent_at">;
      status_log: Table<StatusLogRow, "id" | "from_status" | "reason" | "at">;
      sessions: Table<SessionRow, "id" | "duration_minutes" | "zoom_meeting_id" | "recording_url" | "homework_text" | "homework_due_at" | "created_at" | "updated_at">;
      staff_log: Table<StaffLogRow, "id" | "detail" | "application_id" | "at">;
      teachers: Table<TeacherRow, "id" | "email" | "whatsapp_e164" | "expertise" | "availability" | "is_available" | "max_students" | "notes" | "is_active" | "created_at" | "updated_at">;
      teacher_programs: Table<TeacherProgramRow, never>;
      teacher_assignments: Table<TeacherAssignmentRow, "assigned_at">;
      legacy_applications: Table<LegacyApplicationRow, "id" | "message" | "status" | "submission_count" | "source_path" | "user_agent" | "ip_hash" | "created_at" | "updated_at">;
      corporate_inquiries: Table<CorporateInquiryRow, "id" | "contact_name" | "company_size" | "training_interests" | "team_size" | "timeline" | "source" | "utm_source" | "utm_medium" | "utm_campaign" | "tag" | "job_title" | "message" | "status" | "submission_count" | "source_path" | "user_agent" | "ip_hash" | "created_at" | "updated_at">;
      rate_limit_events: Table<{ id: number; bucket_key: string; created_at: string }, "id" | "created_at">;
    };
    Views: Record<string, never>;
    Functions: {
      submit_application: {
        Args: {
          p_full_name: string;
          p_email: string;
          p_role_title: string;
          p_course_slug: string;
          p_country_code: string;
          p_learner_status: LearnerStatus;
          p_message: string | null;
          p_source_path: string | null;
          p_user_agent: string | null;
          p_ip_hash: string | null;
        };
        Returns: { application_id: string; is_duplicate: boolean }[];
      };
      submit_corporate_inquiry: {
        Args: {
          p_company_name: string;
          p_contact_name: string;
          p_work_email: string;
          p_job_title: string | null;
          p_country_code: string;
          p_company_size: string;
          p_training_interests: string[];
          p_delivery_preference: string;
          p_message: string | null;
          p_source_path: string | null;
          p_user_agent: string | null;
          p_ip_hash: string | null;
        };
        Returns: { inquiry_id: string; is_duplicate: boolean }[];
      };
      submit_team_inquiry: {
        Args: {
          p_company_name: string;
          p_work_email: string;
          p_team_size: string;
          p_format: string;
          p_country_code: string;
          p_timeline: string | null;
          p_message?: string | null;
          p_source?: string | null;
          p_utm_source?: string | null;
          p_utm_medium?: string | null;
          p_utm_campaign?: string | null;
          p_source_path?: string | null;
          p_user_agent?: string | null;
          p_ip_hash?: string | null;
        };
        Returns: { inquiry_id: string; is_duplicate: boolean }[];
      };
      create_application: {
        Args: { p: Json };
        Returns: {
          application_id: string;
          public_ref: string;
          token: string;
          status: ApplicationStatus;
          is_duplicate: boolean;
        }[];
      };
      transition_application: {
        Args: {
          p_application_id: string;
          p_from: ApplicationStatus;
          p_to: ApplicationStatus;
          p_actor: string;
          p_reason?: string | null;
        };
        Returns: boolean;
      };
      seats_taken: { Args: { p_program_id: string }; Returns: number };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      current_staff_role: { Args: Record<string, never>; Returns: StaffRole | null };
      check_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      is_staff: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: {
      application_status: ApplicationStatus;
      staff_role: StaffRole;
      submission_status: SubmissionStatus;
      learner_status: LearnerStatus;
      enrollment_status: EnrollmentStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
