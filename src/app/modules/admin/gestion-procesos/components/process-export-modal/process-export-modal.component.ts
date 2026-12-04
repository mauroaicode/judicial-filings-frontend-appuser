import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { finalize } from 'rxjs/operators';
import { ProcessFilter } from '@app/core/models/process/process.model';
import {
  AppUserProcessExport,
  AppUserProcessExportFormat,
  ProcessExportFilterChip,
} from '@app/core/models/process/process-export.model';
import { ProcessExportService } from '@app/core/services/process/process-export.service';
import { ProcessExportTrackerService } from '@app/core/services/process/process-export-tracker.service';
import {
  buildProcessExportPayload,
  describeProcessExportFilters,
  readExportOptions,
  resolveExportFormat,
  resolveExportMessage,
} from '@app/core/utils/process-export.util';

const PDF_PROCESS_LIMIT = 800;

@Component({
  selector: 'app-process-export-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslocoPipe],
  templateUrl: './process-export-modal.component.html',
  styleUrl: './process-export-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProcessExportModalComponent {
  private readonly _api = inject(ProcessExportService);
  private readonly _tracker = inject(ProcessExportTrackerService);
  private readonly _transloco = inject(TranslocoService);
  private readonly _fb = inject(FormBuilder);
  private _historyRequest = 0;
  private readonly _page = signal(1);

  readonly open = input(false);
  readonly initialTab = input<'config' | 'history'>('config');
  readonly filters = input<ProcessFilter>({});
  readonly totalProcesses = input<number | null>(null);
  readonly highlightId = input<string | null>(null);
  readonly requestId = input(0);
  readonly closed = output<void>();

  readonly pdfProcessLimit = PDF_PROCESS_LIMIT;
  readonly tab = signal<'config' | 'history'>('config');
  readonly selectedFormat = signal<AppUserProcessExportFormat>('xlsx');
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly items = signal<AppUserProcessExport[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly pagination = signal<{ current: number; last: number; total: number } | null>(null);
  readonly downloadingId = signal<string | null>(null);
  readonly rerunningId = signal<string | null>(null);

  readonly form = this._fb.nonNullable.group({
    format: 'xlsx' as AppUserProcessExportFormat,
    include_plaintiffs: true,
    include_defendants: true,
    include_other_subjects: true,
  });

  readonly filterChips = computed(() => describeProcessExportFilters(this.filters()));
  readonly exceedsPdfLimit = computed(() => {
    const total = this.totalProcesses();
    return this.selectedFormat() === 'pdf' && typeof total === 'number' && total > this.pdfProcessLimit;
  });

  constructor() {
    effect(() => {
      const requestId = this.requestId();
      const isOpen = this.open();
      const nextTab = this.initialTab();
      if (!isOpen || requestId === 0) return;
      untracked(() => {
        this.tab.set(nextTab);
        if (nextTab === 'config') {
          this._resetForm();
        } else {
          this.loadHistory(1);
        }
      });
    });

    this._tracker.changed$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.open() && this.tab() === 'history') {
        this.loadHistory(this._page());
      }
    });
  }

  close(): void {
    this.closed.emit();
  }

  setTab(tab: 'config' | 'history'): void {
    this.tab.set(tab);
    if (tab === 'history') this.loadHistory(1);
  }

  setFormat(format: AppUserProcessExportFormat): void {
    this.selectedFormat.set(format);
    this.form.controls.format.setValue(format);
    this.submitError.set(null);
  }

  submit(): void {
    if (this.submitting()) return;

    const value = this.form.getRawValue();
    const payload = buildProcessExportPayload(this.filters(), value);
    this.submitting.set(true);
    this.submitError.set(null);

    this._api
      .enqueue(payload)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (response) => {
          this._tracker.track(response.export.id);
          this._tracker.markChanged();
          this._tracker.pushToast({
            tone: 'info',
            title: this._transloco.translate('gestionProcesos.export.queuedTitle'),
            message: resolveExportMessage(
              response.message,
              this._transloco.translate('gestionProcesos.export.queued'),
            ),
            durationMs: 6000,
          });
          this.closed.emit();
        },
        error: (error: unknown) => {
          this.submitError.set(this._apiErrorMessage(error, 'gestionProcesos.export.submitError'));
        },
      });
  }

  loadHistory(page: number): void {
    const request = ++this._historyRequest;
    this.loading.set(true);
    this.loadError.set(false);

    this._api
      .list(page, 15)
      .pipe(
        finalize(() => {
          if (request === this._historyRequest) this.loading.set(false);
        }),
      )
      .subscribe({
        next: (response) => {
          if (request !== this._historyRequest) return;
          const data = Array.isArray(response.data) ? response.data : [];
          this.items.set(data);
          this._page.set(response.current_page || page);
          this.pagination.set({
            current: response.current_page || page,
            last: response.last_page || 1,
            total: response.total || data.length,
          });
          this._scrollHighlightIntoView();
        },
        error: () => {
          if (request !== this._historyRequest) return;
          this.loadError.set(true);
        },
      });
  }

  async download(item: AppUserProcessExport): Promise<void> {
    if (!item.downloadable || this.downloadingId()) return;
    this.downloadingId.set(item.id);
    try {
      await this._api.downloadFile(item.id, item.file_name, this.itemFormat(item));
    } catch (error) {
      this._tracker.notifyDownloadFailure(error, item.id);
    } finally {
      this.downloadingId.set(null);
    }
  }

  async rerun(item: AppUserProcessExport): Promise<void> {
    if (this.rerunningId() || item.status === 'pending' || item.status === 'processing') return;
    this.rerunningId.set(item.id);
    try {
      await this._tracker.rerun(item.id);
    } finally {
      this.rerunningId.set(null);
    }
  }

  itemFormat(item: AppUserProcessExport): AppUserProcessExportFormat {
    return resolveExportFormat(item.format, item.file_name);
  }

  formatShortKey(format: AppUserProcessExportFormat): string {
    return format === 'pdf'
      ? 'gestionProcesos.export.formats.pdf.short'
      : 'gestionProcesos.export.formats.xlsx.short';
  }

  submitKey(format: AppUserProcessExportFormat): string {
    return format === 'pdf'
      ? 'gestionProcesos.export.submitPdf'
      : 'gestionProcesos.export.submitXlsx';
  }

  downloadKey(format: AppUserProcessExportFormat): string {
    return format === 'pdf'
      ? 'gestionProcesos.export.downloadPdf'
      : 'gestionProcesos.export.downloadXlsx';
  }

  formatBadgeClass(format: AppUserProcessExportFormat): string {
    return format === 'pdf'
      ? 'border-error/30 bg-error/10 text-error'
      : 'border-success/30 bg-success/10 text-success';
  }

  statusKey(status: AppUserProcessExport['status']): string {
    return `gestionProcesos.export.status.${status}`;
  }

  statusClass(status: AppUserProcessExport['status']): string {
    if (status === 'completed') return 'badge-success';
    if (status === 'processing') return 'badge-warning';
    if (status === 'failed') return 'badge-error';
    return 'badge-ghost';
  }

  chipsFor(item: AppUserProcessExport): ProcessExportFilterChip[] {
    return describeProcessExportFilters(item.filters);
  }

  optionSummary(item: AppUserProcessExport): string {
    const options = readExportOptions(item.filters);
    const subjects: string[] = [];
    if (options.include_plaintiffs) {
      subjects.push(this._transloco.translate('gestionProcesos.export.optionsSummary.plaintiffs'));
    }
    if (options.include_defendants) {
      subjects.push(this._transloco.translate('gestionProcesos.export.optionsSummary.defendants'));
    }
    if (options.include_other_subjects) {
      subjects.push(this._transloco.translate('gestionProcesos.export.optionsSummary.others'));
    }

    const subjectText = subjects.length
      ? this._transloco.translate('gestionProcesos.export.optionsSummary.subjectsSome', {
          list: subjects.join(', '),
        })
      : this._transloco.translate('gestionProcesos.export.optionsSummary.noSubjects');

    return `${subjectText}.`;
  }

  private _resetForm(): void {
    this.submitError.set(null);
    this.selectedFormat.set('xlsx');
    this.form.reset({
      format: 'xlsx',
      include_plaintiffs: true,
      include_defendants: true,
      include_other_subjects: true,
    });
  }

  private _scrollHighlightIntoView(): void {
    const id = this.highlightId();
    if (!id) return;
    queueMicrotask(() => {
      document.getElementById(`process-export-${id}`)?.scrollIntoView({ block: 'nearest' });
    });
  }

  private _apiErrorMessage(error: unknown, fallbackKey: string): string {
    const fallback = this._transloco.translate(fallbackKey);
    if (!error || typeof error !== 'object') return fallback;
    const body = (error as { error?: { message?: string; errors?: Record<string, string[] | string> } }).error;
    const errors = body?.errors;
    if (errors) {
      const first = Object.values(errors)
        .flat()
        .find((message) => typeof message === 'string' && message.trim());
      if (first) return first;
    }
    return resolveExportMessage(body?.message, fallback);
  }
}
