export type AppUserProcessExportStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type AppUserProcessStatus =
  | 'active'
  | 'inactive'
  | 'pending_hearing'
  | 'suspended_insolvency'
  | 'suspended_payment_agreement'
  | 'suspended';

export type AppUserLawyerRole = 'plaintiff' | 'defendant' | 'none';

export type AppUserSeverityColor =
  | 'red'
  | 'yellow'
  | 'green'
  | 'none'
  | 'pending_hearing'
  | 'suspended_insolvency'
  | 'suspended_payment_agreement'
  | 'suspended';

export type AppUserProcessPrivacy = 'private' | 'public';

/** Filtros de Gestión de Procesos que acepta `POST /processes/export`. */
export interface AppUserProcessExportFilters {
  process_number?: string;
  court?: string;
  process_class?: string;
  plaintiff?: string;
  defendant?: string;
  other_subjects?: string;
  created_at?: string;
  created_at_from?: string;
  created_at_to?: string;
  process_date?: string;
  process_date_from?: string;
  process_date_to?: string;
  last_api_update_from?: string;
  last_api_update_to?: string;
  status?: AppUserProcessStatus;
  lawyer_role?: AppUserLawyerRole;
  severity_color?: AppUserSeverityColor;
  privacy?: AppUserProcessPrivacy;
  has_multiple_instances?: boolean;
  alta_manual?: boolean;
  removed_from_judicial_branch?: boolean;
}

export interface AppUserProcessExportOptions {
  include_plaintiffs: boolean;
  include_defendants: boolean;
  include_other_subjects: boolean;
  include_actions: boolean;
  actions_from?: string;
  actions_to?: string;
}

export type AppUserProcessExportPayload = AppUserProcessExportFilters & AppUserProcessExportOptions;

export interface AppUserProcessExport {
  id: string;
  organization_id: string;
  status: AppUserProcessExportStatus;
  filters: AppUserProcessExportPayload | null;
  row_count: number;
  action_row_count: number;
  file_name: string | null;
  error_message: string | null;
  downloadable: boolean;
  download_url: string | null;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface AppUserProcessExportResponse {
  message?: string;
  export: AppUserProcessExport;
}

export interface AppUserProcessExportListResponse {
  current_page: number;
  data: AppUserProcessExport[];
  last_page: number;
  per_page: number;
  total: number;
  from?: number | null;
  to?: number | null;
}

/** Notificación `AppUserProcessExportFinished` (`type: app-user-process-export-finished`). */
export interface AppUserProcessExportFinishedEvent {
  export_id: string;
  status: AppUserProcessExportStatus;
  row_count?: number;
  action_row_count?: number;
  downloadable?: boolean;
  download_url?: string | null;
  file_name?: string | null;
  error_message?: string | null;
}

export interface ProcessExportToast {
  tone: 'info' | 'success' | 'error';
  title: string;
  message: string;
  durationMs?: number;
  actionLabel?: string;
  action?: 'download' | 'rerun';
  exportId?: string;
  fileName?: string | null;
}

export interface ProcessExportFilterChip {
  id: string;
  labelKey: string;
  /** Texto ya listo (radicado, fechas, valores libres). */
  text?: string;
  /** Clave transloco para valores cerrados (estado, semáforo, rol). */
  valueKey?: string;
}

/**
 * Filtros de la tabla (strings libres) o el objeto `filters` guardado en una exportación.
 * Acepta `null` y `''` para poder descartarlos antes de armar el POST.
 */
export interface ProcessExportFilterSource {
  process_number?: string | null;
  court?: string | null;
  process_class?: string | null;
  plaintiff?: string | null;
  defendant?: string | null;
  other_subjects?: string | null;
  created_at?: string | null;
  created_at_from?: string | null;
  created_at_to?: string | null;
  process_date?: string | null;
  process_date_from?: string | null;
  process_date_to?: string | null;
  last_api_update_from?: string | null;
  last_api_update_to?: string | null;
  status?: string | null;
  lawyer_role?: string | null;
  severity_color?: string | null;
  privacy?: string | null;
  has_multiple_instances?: boolean | null;
  alta_manual?: boolean | null;
  removed_from_judicial_branch?: boolean | null;
  include_plaintiffs?: boolean | null;
  include_defendants?: boolean | null;
  include_other_subjects?: boolean | null;
  include_actions?: boolean | null;
  actions_from?: string | null;
  actions_to?: string | null;
}

export interface ProcessExportOptionState {
  include_plaintiffs: boolean;
  include_defendants: boolean;
  include_other_subjects: boolean;
  include_actions: boolean;
  actions_from?: string;
  actions_to?: string;
}
