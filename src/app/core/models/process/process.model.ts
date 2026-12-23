import { ProcessCourtDirectory } from '@app/core/models/court-directory/court-directory.model';

/**
 * Process Instance - Una instancia dentro de un proceso (mismo radicado, otro despacho)
 */
export interface ProcessInstance {
  index: number;
  id: string;
  process_number: string;
  court: string;
  process_class: string;
  subclass_process: string;
  process_date: string;
  last_activity_date: string | null;
  is_private: boolean;
  has_multiple_instances: boolean;
  status?: ProcessStatusCode;
  status_label: string;
  created_at: string;
  term_start_date?: string | null;
  term_end_date?: string | null;
  plaintiff: string | null;
  defendant: string | null;
  plaintiffs?: string[];
  defendants?: string[];
  other_subject?: string | null;
  others_count?: number | null;
  others?: string[];
  subjects_count?: number | null;
  speaker?: string | null;
  alert_level?: 'red' | 'yellow' | 'green' | null;
  lawyer_role?: string | null;
  /** True when this instance was registered by an advisor (manual sync). */
  is_manual_sync?: boolean;
  /** Inactivity semaphore state (paused while a suspension task is active). */
  semaphore?: ProcessSemaphore | null;
}

/**
 * Machine status codes from the API.
 */
export type ProcessStatusCode =
  | 'active'
  | 'inactive'
  | 'pending_hearing'
  | 'suspended_insolvency'
  | 'suspended_payment_agreement'
  | 'suspended'
  | string;

/**
 * Inactivity semaphore metadata. When `paused` is true, tracking colors are frozen
 * (typically due to an Agenda suspension task).
 */
export interface ProcessSemaphore {
  paused: boolean;
  reason?: string | null;
  message?: string | null;
}

/**
 * Process Model - Based on API response (una fila por radicado; puede incluir instancias)
 */
export interface Process {
  index: number;
  id: string;
  process_number: string;
  court: string;
  process_class: string;
  subclass_process: string;
  process_date: string;
  last_activity_date: string | null;
  is_private: boolean;
  has_multiple_instances: boolean;
  status?: ProcessStatusCode;
  status_label: string;
  created_at: string;
  plaintiff: string | null;
  defendant: string | null;
  term_start_date?: string | null;
  term_end_date?: string | null;
  /** Lista completa de demandantes (para tooltip) */
  plaintiffs?: string[];
  /** Lista completa de demandados (para tooltip) */
  defendants?: string[];
  other_subject?: string | null;
  others_count?: number | null;
  others?: string[];
  subjects_count?: number | null;
  /** Instancias del mismo radicado (expandible en la tabla) */
  instances?: ProcessInstance[];
  speaker?: string | null;
  alert_level?: 'red' | 'yellow' | 'green' | null;
  lawyer_role?: string | null;
  /** True when this filing was registered by an advisor (manual sync). */
  is_manual_sync?: boolean;
  /** Inactivity semaphore state (paused while a suspension task is active). */
  semaphore?: ProcessSemaphore | null;
  /** UI State: si la fila está seleccionada */
  selected?: boolean;
}

/**
 * Process Filter Options
 */
export interface ProcessFilter {
  process_number?: string;
  court?: string;
  process_class?: string;
  plaintiff?: string;
  defendant?: string;
  other_subjects?: string;
  status?: string; // 'active' | 'inactive' | 'pending_hearing' | 'suspended_insolvency' | 'suspended_payment_agreement' | 'suspended'
  has_multiple_instances?: boolean;
  lawyer_role?: string; // 'plaintiff' | 'defendant'
  severity_color?: string; // 'red' | 'yellow' | 'green' | 'none' | paused status codes | 'suspended' (any paused)
  /** true: con actuaciones retiradas en Rama; false: sin ellas; omitido: todos */
  removed_from_judicial_branch?: boolean;
  process_date_from?: string;
  process_date_to?: string;
  created_at_from?: string;
  created_at_to?: string;
  last_api_update_from?: string;
  last_api_update_to?: string;
  page?: number;
  per_page?: number;
}

/**
 * Laravel Pagination Link
 */
export interface PaginationLink {
  url: string | null;
  label: string;
  active: boolean;
}

/**
 * Process Response from API (Laravel Pagination)
 */
export interface ProcessResponse {
  current_page: number;
  data: Process[];
  first_page_url: string;
  from: number;
  last_page: number;
  last_page_url: string;
  links: PaginationLink[];
  next_page_url: string | null;
  path: string;
  per_page: number;
  prev_page_url: string | null;
  to: number;
  total: number;
}

/**
 * Process Response Meta (simplified for component usage)
 */
export interface ProcessResponseMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  from: number;
  to: number;
}

/**
 * Create Process Response
 */
export type ManualRegistrationReason = 'not_found' | 'private' | 'all_private';

export interface CreateProcessResponse {
  message: string;
  status?: 'manual_review' | 'manual_registration_required' | string;
  reason?: ManualRegistrationReason | string;
  reason_label?: string;
  process_number?: string;
  lawyer_role?: string;
  requires_details?: boolean;
  request_id?: string;
  unassigned_actions_count?: number;
  has_multiple_instances?: boolean;
  total_processes?: number;
  registered_count?: number;
  private_count?: number;
  process?: Process;
  processes?: Process[];
}

export function isManualRegistrationRequiredResponse(
  response: CreateProcessResponse | null | undefined
): boolean {
  return (
    response?.status === 'manual_registration_required' || response?.requires_details === true
  );
}

export function isManualReviewResponse(
  response: CreateProcessResponse | null | undefined
): boolean {
  return response?.status === 'manual_review';
}

export interface ManualRegistrationSubject {
  name: string;
  identification?: string;
}

export interface CreateManualRegistrationRequestPayload {
  process_number: string;
  reason: string;
  lawyer_role: string;
  process_class: string;
  plaintiffs: ManualRegistrationSubject[];
  defendants: ManualRegistrationSubject[];
  other_subjects?: ManualRegistrationSubject[];
}

export interface CreateManualRegistrationRequestResponse {
  message: string;
  status?: 'manual_review' | string;
  reason?: ManualRegistrationReason | string;
  reason_label?: string;
  request_id?: string;
  unassigned_actions_count?: number;
  data?: unknown;
}

/**
 * Process Detail - Full process information
 */
export interface ProcessDetail {
  id: string;
  process_id: number;
  process_number: string;
  court: string;
  speaker?: string | null;
  department: string;
  process_type: string;
  process_class: string;
  subclass_process: string;
  litigants: string | null;
  process_date: string;
  last_activity_date: string | null;
  location: string;
  filing_content: string | null;
  is_private: boolean;
  has_multiple_instances: boolean;
  last_api_update: string;
  status?: ProcessStatusCode;
  status_label: string;
  created_at: string;
  updated_at: string;
  alert_level?: 'red' | 'yellow' | 'green' | null;
  lawyer_role?: string | null;
  /** True when this filing was registered by an advisor (manual sync). */
  is_manual_sync?: boolean;
  /** Related judicial agenda tasks for this process. */
  tasks_count?: number;
  /** Inactivity semaphore state (paused while a suspension task is active). */
  semaphore?: ProcessSemaphore | null;
  /** Actuaciones de este proceso marcadas como retiradas en Rama Judicial. */
  removed_from_judicial_branch_count?: number;
}

/**
 * Process instance summary for detail view selector (GET /processes/:id/instances)
 */
export interface ProcessDetailInstance {
  id: string;
  court: string;
  actions_count: number;
  last_activity_date: string | null;
  last_api_update: string;
  status_label: string;
  lawyer_role?: string | null;
  /** True when this instance was registered by an advisor (manual sync). */
  is_manual_sync?: boolean;
  inactivity_alert_level?: 'red' | 'yellow' | 'green' | null;
}

/**
 * Subject - Process subject (Demandante/Demandado)
 */
export interface Subject {
  id: string;
  subject_registration_id: number;
  subject_type: string; // 'Demandante' | 'Demandado'
  is_cited: boolean;
  identification: string | null;
  name_or_business_name: string;
}

/**
 * Process Detail Response
 */
export interface ProcessDetailResponse {
  process: ProcessDetail;
  subjects: Subject[];
  court_directory?: ProcessCourtDirectory | null;
}

/**
 * Range to highlight inside annotation (keyword match from API)
 */
export interface AlertHighlight {
  start: number;
  end: number;
  text: string;
  source?: string; // 'action' or 'annotation'
}

/**
 * Attached PDF on a process action (media ACL + org can_view_action_documents).
 * Empty array when the org cannot view or is not on the ACL.
 */
export interface ActionDocument {
  id: number;
  original_filename: string;
  size_bytes: number;
  mime_type: string;
}

/**
 * Document in process-wide history (GET /processes/:id/action-documents).
 * Newest uploads first. Dates come pre-formatted from the API
 * (action_date / created_at) — display as-is, do not re-parse as ISO.
 */
export interface ProcessActionDocument extends ActionDocument {
  /** Localized datetime, e.g. "Lunes, 12 de Octubre de 2026 1:16pm" */
  created_at?: string | null;
  uploaded_at?: string | null;
  action_id?: string | null;
  action?: string | null;
  /** Localized date, e.g. "Viernes, 9 de Octubre de 2026" */
  action_date?: string | null;
  annotation?: string | null;
}

export interface ProcessActionDocumentsFilter {
  page?: number;
  per_page?: number;
}

/**
 * Paginated process document history (Laravel-style or { data, meta }).
 */
export interface ProcessActionDocumentsResponse {
  data: ProcessActionDocument[];
  current_page?: number;
  per_page?: number;
  total?: number;
  last_page?: number;
  from?: number | null;
  to?: number | null;
  meta?: {
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
    from?: number | null;
    to?: number | null;
  };
}

/**
 * Action - Process action/actuación
 */
export interface Action {
  index?: number;
  id: string;
  action_registration_id?: number;
  cons_action?: number;
  action_date: string;
  registration_date: string;
  action: string;
  annotation: string | null;
  term_start_date?: string | null;
  term_end_date?: string | null;
  court?: string;
  created_at?: string;
  updated_at?: string;
  /** Optional: ranges to highlight in annotation (e.g. keywords like "Sentencia") */
  alert_highlights?: AlertHighlight[] | null;
  notified_action_id?: string | null;
  fijacion_action_id?: string | null;
  related_action?: Action | null;
  /** PDFs visible to the current org; omit/empty → no document CTA */
  documents?: ActionDocument[] | null;
  /** True when an admin marked this actuación as withdrawn from Rama Judicial. */
  removed_from_judicial_branch?: boolean;
  /** Pre-formatted datetime from the API. */
  removed_from_judicial_branch_at?: string | null;
  removed_from_judicial_branch_reason?: string | null;
}

/**
 * Alert keyword for filtering actions (from GET processes/:id/alert-keywords)
 */
export interface AlertKeyword {
  id: string;
  name: string;
  slug: string;
}

export interface AlertKeywordsResponse {
  data: AlertKeyword[];
}

/**
 * Alert keyword with count (from GET processes/:id/alert-keyword-stats)
 */
export interface AlertKeywordStat {
  id: string;
  name: string;
  slug: string;
  count: number;
}

export interface AlertKeywordStatsResponse {
  data: AlertKeywordStat[];
}

/**
 * Action Filter Options
 */
export interface ActionFilter {
  action_date_from?: string;
  action_date_to?: string;
  registration_date_from?: string;
  registration_date_to?: string;
  /** Filtrar por tipo de alerta (slug del keyword) */
  alert_slug?: string;
  search?: string;
  /**
   * Omitido: todas. true: solo retiradas en Rama. false: ocultar retiradas.
   */
  removed_from_judicial_branch?: boolean;
  page?: number;
  per_page?: number;
}

/**
 * Action Response from API (Laravel Pagination)
 */
export interface ActionResponse {
  current_page: number;
  data: Action[];
  first_page_url: string;
  from: number;
  last_page: number;
  last_page_url: string;
  links: PaginationLink[];
  next_page_url: string | null;
  path: string;
  per_page: number;
  prev_page_url: string | null;
  to: number;
  total: number;
}

/**
 * Bulk Role Update Alert Data
 */
export interface BulkRoleUpdateAlert {
  count: number;
  process_ids: string[];
}

/**
 * Bulk Role Update Failure Data
 */
export interface BulkRoleUpdateFailure {
  count: number;
  process_numbers: string[];
}

/**
 * Bulk Role Update Response
 */
export interface BulkRoleUpdateResponse {
  message: string;
  total_updated: number;
  red_alerts: BulkRoleUpdateAlert;
  yellow_alerts: BulkRoleUpdateAlert;
  green_alerts: BulkRoleUpdateAlert;
  no_alerts: BulkRoleUpdateAlert;
  failed: BulkRoleUpdateFailure;
}

/**
 * Action Response Meta (simplified for component usage)
 */
export interface ActionResponseMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  from: number;
  to: number;
}

/**
 * Effective active-process quota for the authenticated user's organization.
 * GET /app-user/process-quota — app_user only sees the effective limit.
 */
export interface OrganizationProcessQuota {
  active_processes_count: number;
  max_active_processes: number | null;
  remaining_slots: number | null;
  is_unlimited: boolean;
  is_at_limit: boolean;
  can_add_process: boolean;
}

/**
 * Soft-delete processes from the lawyer's organization.
 * DELETE /app-user/processes/{id} or DELETE /app-user/processes
 */
export interface TrashProcessesSkipped {
  id?: string;
  process_id?: string;
  reason?: string;
}

export interface TrashProcessesResponse {
  message?: string;
  trashed_count: number;
  trashed_ids: string[];
  skipped?: TrashProcessesSkipped[] | string[];
  quota?: OrganizationProcessQuota;
}

/**
 * Filing waiting for advisor registration (not a process yet).
 * GET /app-user/processes/manual-registration-requests
 */
export interface ManualRegistrationRequest {
  id: string;
  process_number: string;
  reason: string;
  reason_label: string;
  status: string;
  lawyer_role: string | null;
  unassigned_actions_count: number;
  requested_by_name: string | null;
  requested_by_identification: string | null;
  created_at: string;
}

export interface ManualRegistrationRequestsResponse {
  count: number;
  data: ManualRegistrationRequest[];
}
