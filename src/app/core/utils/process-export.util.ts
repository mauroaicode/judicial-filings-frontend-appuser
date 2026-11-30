import { HttpErrorResponse } from '@angular/common/http';
import {
  AppUserProcessExport,
  AppUserProcessExportFinishedEvent,
  AppUserProcessExportPayload,
  ProcessExportFilterChip,
  ProcessExportFilterSource,
  ProcessExportOptionState,
} from '@app/core/models/process/process-export.model';

const EXPORT_FINISHED_TYPES = new Set([
  'app-user-process-export-finished',
  'AppUserProcessExportFinished',
]);

const STRING_FILTER_KEYS = [
  'process_number',
  'court',
  'process_class',
  'plaintiff',
  'defendant',
  'other_subjects',
  'created_at',
  'created_at_from',
  'created_at_to',
  'process_date',
  'process_date_from',
  'process_date_to',
  'last_api_update_from',
  'last_api_update_to',
  'status',
  'lawyer_role',
  'severity_color',
  'privacy',
] as const;

const BOOLEAN_FILTER_KEYS = [
  'has_multiple_instances',
  'alta_manual',
  'removed_from_judicial_branch',
] as const;

const STATUS_VALUE_KEYS: Record<string, string> = {
  active: 'gestionProcesos.filters.statusActive',
  inactive: 'gestionProcesos.filters.statusInactive',
  pending_hearing: 'gestionProcesos.filters.statusPendingHearing',
  suspended_insolvency: 'gestionProcesos.filters.statusSuspendedInsolvency',
  suspended_payment_agreement: 'gestionProcesos.filters.statusSuspendedPaymentAgreement',
  suspended: 'gestionProcesos.filters.severitySuspendedAny',
};

const ROLE_VALUE_KEYS: Record<string, string> = {
  plaintiff: 'gestionProcesos.export.chips.rolePlaintiff',
  defendant: 'gestionProcesos.export.chips.roleDefendant',
  none: 'gestionProcesos.export.chips.roleNone',
};

const SEVERITY_VALUE_KEYS: Record<string, string> = {
  red: 'gestionProcesos.export.chips.severityRed',
  yellow: 'gestionProcesos.export.chips.severityYellow',
  green: 'gestionProcesos.export.chips.severityGreen',
  none: 'gestionProcesos.export.chips.severityNone',
  pending_hearing: 'gestionProcesos.filters.severityPendingHearing',
  suspended_insolvency: 'gestionProcesos.filters.severitySuspendedInsolvency',
  suspended_payment_agreement: 'gestionProcesos.filters.severitySuspendedPaymentAgreement',
  suspended: 'gestionProcesos.filters.severitySuspendedAny',
};

const PRIVACY_VALUE_KEYS: Record<string, string> = {
  private: 'gestionProcesos.export.chips.privacyPrivate',
  public: 'gestionProcesos.export.chips.privacyPublic',
};

export function isActionsDateRangeValid(from: string, to: string): boolean {
  const start = from.trim();
  const end = to.trim();
  if (!start || !end) return true;
  return start <= end;
}

export function buildProcessExportPayload(
  filters: ProcessExportFilterSource,
  options: {
    include_plaintiffs: boolean;
    include_defendants: boolean;
    include_other_subjects: boolean;
    include_actions: boolean;
    actions_from: string;
    actions_to: string;
  },
): AppUserProcessExportPayload {
  const payload: AppUserProcessExportPayload = {
    include_plaintiffs: options.include_plaintiffs,
    include_defendants: options.include_defendants,
    include_other_subjects: options.include_other_subjects,
    include_actions: options.include_actions,
  };

  for (const key of STRING_FILTER_KEYS) {
    const value = filters[key];
    if (typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (!trimmed) continue;
    payload[key] = trimmed as never;
  }

  for (const key of BOOLEAN_FILTER_KEYS) {
    const value = filters[key];
    if (typeof value !== 'boolean') continue;
    payload[key] = value;
  }

  if (options.include_actions) {
    const from = options.actions_from.trim();
    const to = options.actions_to.trim();
    if (from) payload.actions_from = from;
    if (to) payload.actions_to = to;
  }

  return payload;
}

export function describeProcessExportFilters(
  filters: ProcessExportFilterSource | AppUserProcessExportPayload | null | undefined,
): ProcessExportFilterChip[] {
  if (!filters || typeof filters !== 'object') return [];

  const chips: ProcessExportFilterChip[] = [];
  const source = filters as ProcessExportFilterSource;

  pushTextChip(chips, 'process_number', 'gestionProcesos.export.chips.processNumber', source.process_number);
  pushTextChip(chips, 'court', 'gestionProcesos.export.chips.court', source.court);
  pushTextChip(chips, 'process_class', 'gestionProcesos.export.chips.processClass', source.process_class);
  pushTextChip(chips, 'plaintiff', 'gestionProcesos.export.chips.plaintiff', source.plaintiff);
  pushTextChip(chips, 'defendant', 'gestionProcesos.export.chips.defendant', source.defendant);
  pushTextChip(chips, 'other_subjects', 'gestionProcesos.export.chips.otherSubjects', source.other_subjects);
  pushMappedChip(chips, 'status', 'gestionProcesos.export.chips.status', source.status, STATUS_VALUE_KEYS);
  pushMappedChip(chips, 'lawyer_role', 'gestionProcesos.export.chips.role', source.lawyer_role, ROLE_VALUE_KEYS);
  pushMappedChip(
    chips,
    'severity_color',
    'gestionProcesos.export.chips.severity',
    source.severity_color,
    SEVERITY_VALUE_KEYS,
  );
  pushMappedChip(chips, 'privacy', 'gestionProcesos.export.chips.privacy', source.privacy, PRIVACY_VALUE_KEYS);
  pushRangeChip(
    chips,
    'process_date',
    'gestionProcesos.export.chips.processDate',
    source.process_date,
    source.process_date_from,
    source.process_date_to,
  );
  pushRangeChip(
    chips,
    'created_at',
    'gestionProcesos.export.chips.createdAt',
    source.created_at,
    source.created_at_from,
    source.created_at_to,
  );
  pushRangeChip(
    chips,
    'last_api_update',
    'gestionProcesos.export.chips.lastUpdate',
    undefined,
    source.last_api_update_from,
    source.last_api_update_to,
  );
  pushBooleanChip(
    chips,
    'has_multiple_instances',
    'gestionProcesos.export.chips.multipleInstances',
    source.has_multiple_instances,
  );
  pushBooleanChip(chips, 'alta_manual', 'gestionProcesos.export.chips.manual', source.alta_manual);
  if (source.removed_from_judicial_branch === true || source.removed_from_judicial_branch === false) {
    chips.push({
      id: 'removed_from_judicial_branch',
      labelKey: 'gestionProcesos.export.chips.removed',
      valueKey: source.removed_from_judicial_branch
        ? 'gestionProcesos.export.chips.withRemoved'
        : 'gestionProcesos.export.chips.withoutRemoved',
    });
  }

  return chips;
}

export function readExportOptions(
  filters: AppUserProcessExportPayload | ProcessExportFilterSource | null | undefined,
): ProcessExportOptionState {
  const source = (
    filters && typeof filters === 'object' ? filters : {}
  ) as Partial<AppUserProcessExportPayload>;
  return {
    include_plaintiffs: readBoolean(source.include_plaintiffs, true),
    include_defendants: readBoolean(source.include_defendants, true),
    include_other_subjects: readBoolean(source.include_other_subjects, true),
    include_actions: readBoolean(source.include_actions, false),
    actions_from: readOptionalString(source.actions_from),
    actions_to: readOptionalString(source.actions_to),
  };
}

export function isProcessExportFinishedPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const record = payload as Record<string, unknown>;
  const data = record['data'];
  const dataRecord = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  return (
    isProcessExportFinishedType(record['type']) ||
    isProcessExportFinishedType(record['notification_type']) ||
    isProcessExportFinishedType(dataRecord?.['type']) ||
    isProcessExportFinishedType(dataRecord?.['notification_type'])
  );
}

export function parseProcessExportFinishedEvent(payload: unknown): AppUserProcessExportFinishedEvent | null {
  if (!isProcessExportFinishedPayload(payload) || !payload || typeof payload !== 'object') return null;

  const record = payload as Record<string, unknown>;
  const data = record['data'];
  const dataRecord = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const source = { ...record, ...dataRecord };
  const exportId = readOptionalString(source['export_id']);
  const status = source['status'];
  if (!exportId || !isExportStatus(status)) return null;

  return {
    export_id: exportId,
    status,
    row_count: readOptionalNumber(source['row_count']),
    action_row_count: readOptionalNumber(source['action_row_count']),
    downloadable: source['downloadable'] === true,
    download_url: readNullableString(source['download_url']),
    file_name: readNullableString(source['file_name']),
    error_message: readNullableString(source['error_message']),
  };
}

export function toProcessExportFinishedEvent(item: AppUserProcessExport): AppUserProcessExportFinishedEvent {
  return {
    export_id: item.id,
    status: item.status,
    row_count: item.row_count,
    action_row_count: item.action_row_count,
    downloadable: item.downloadable,
    download_url: item.download_url,
    file_name: item.file_name,
    error_message: item.error_message,
  };
}

export function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;

  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return sanitizeXlsxName(decodeURIComponent(utf8Match[1].trim()));
    } catch {
      return sanitizeXlsxName(utf8Match[1].trim());
    }
  }

  const plainMatch = /filename="?([^";]+)"?/i.exec(header);
  return sanitizeXlsxName(plainMatch?.[1] ?? '');
}

export function saveAuthenticatedDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename.trim() || 'procesos.xlsx';
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export async function readExportDownloadError(error: unknown): Promise<{ status: number; message: string }> {
  if (!(error instanceof HttpErrorResponse)) {
    return { status: 0, message: '' };
  }

  let message = '';
  const body = error.error;
  if (body instanceof Blob) {
    message = await readBlobMessage(body);
  } else if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
    message = body.message;
  }

  return { status: error.status, message };
}

function isProcessExportFinishedType(value: unknown): boolean {
  return typeof value === 'string' && EXPORT_FINISHED_TYPES.has(value);
}

function isExportStatus(value: unknown): value is AppUserProcessExportFinishedEvent['status'] {
  return value === 'pending' || value === 'processing' || value === 'completed' || value === 'failed';
}

function pushTextChip(
  chips: ProcessExportFilterChip[],
  id: string,
  labelKey: string,
  value: unknown,
): void {
  const text = readOptionalString(value);
  if (!text) return;
  chips.push({ id, labelKey, text });
}

function pushMappedChip(
  chips: ProcessExportFilterChip[],
  id: string,
  labelKey: string,
  value: unknown,
  valueKeys: Record<string, string>,
): void {
  const text = readOptionalString(value);
  if (!text) return;
  const valueKey = valueKeys[text];
  chips.push(valueKey ? { id, labelKey, valueKey } : { id, labelKey, text });
}

function pushRangeChip(
  chips: ProcessExportFilterChip[],
  id: string,
  labelKey: string,
  single: unknown,
  from: unknown,
  to: unknown,
): void {
  const fromText = readOptionalString(from);
  const toText = readOptionalString(to);
  if (fromText || toText) {
    chips.push({
      id,
      labelKey,
      text: fromText && toText ? `${fromText} – ${toText}` : fromText || toText,
    });
    return;
  }

  const singleText = readOptionalString(single);
  if (singleText) chips.push({ id, labelKey, text: singleText });
}

function pushBooleanChip(
  chips: ProcessExportFilterChip[],
  id: string,
  labelKey: string,
  value: unknown,
): void {
  if (value !== true && value !== false) return;
  chips.push({
    id,
    labelKey,
    valueKey: value ? 'gestionProcesos.export.chips.yes' : 'gestionProcesos.export.chips.no',
  });
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function readOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function readNullableString(value: unknown): string | null {
  return readOptionalString(value) ?? null;
}

function readOptionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function sanitizeXlsxName(raw: string): string | null {
  const cleaned = raw
    .replace(/[/\\]/g, '')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!cleaned) return null;
  return /\.xlsx$/i.test(cleaned) ? cleaned : `${cleaned}.xlsx`;
}

async function readBlobMessage(blob: Blob): Promise<string> {
  try {
    const text = await blob.text();
    const json = JSON.parse(text) as { message?: unknown };
    return typeof json.message === 'string' ? json.message : '';
  } catch {
    return '';
  }
}
