import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  ViewEncapsulation,
  computed,
  afterNextRender,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ProcessNumberPipe } from '@app/shared/pipes/process-number.pipe';
import { Router, ActivatedRoute, ParamMap } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ProcessAlertTooltipComponent } from '@app/shared/components/process-alert-tooltip/process-alert-tooltip.component';
import { ProcessService } from '@app/core/services/process/process.service';
import { ProcessRefreshService } from '@app/core/services/process/process-refresh.service';
import { ProcessQuotaService } from '@app/core/services/process/process-quota.service';
import { ProcessExportTrackerService } from '@app/core/services/process/process-export-tracker.service';
import { Process, ProcessInstance, ProcessFilter, ProcessResponseMeta, CreateProcessResponse, TrashProcessesResponse, isManualReviewResponse, isManualRegistrationRequiredResponse, CreateManualRegistrationRequestResponse } from '@app/core/models/process/process.model';
import { DataTableColumn } from '@app/shared/components/data-table/data-table.component';
import { DateRange } from '@app/shared/components/date-range-picker/date-range-picker.component';
// TODO(app-user filters): reactivar DateRangePickerComponent junto con los rangos de fecha
// import { DateRangePickerComponent } from '@app/shared/components/date-range-picker/date-range-picker.component';
import { DashboardService } from '@app/core/services/dashboard/dashboard.service';
import { DashboardStatsCardsComponent } from '../dashboard/components/dashboard-stats-cards/dashboard-stats-cards.component';
import { NotificationsDrawerComponent } from '@app/shared/components/notifications-drawer/notifications-drawer.component';
import type { SemaphoreColor, DashboardStatsCardType } from '@app/core/models/dashboard/dashboard-stats.model';
import { NotificationsDrawerStateService } from '@app/core/services/notification/notifications-drawer-state.service';
import { NotificationService } from '@app/core/services/notification/notification.service';
import type { OrganizationNotificationRow } from '@app/core/models/notification/organization-notification.model';

import { RoleSelectionModalComponent } from './components/role-selection-modal/role-selection-modal.component';
import { ManualRegistrationRequestsModalComponent } from './components/manual-registration-requests-modal/manual-registration-requests-modal.component';
import { ManualRegistrationDetailsModalComponent } from './components/manual-registration-details-modal/manual-registration-details-modal.component';
import { ProcessExportModalComponent } from './components/process-export-modal/process-export-modal.component';
import { AuthenticatedLayoutComponent } from '@app/layout/layouts/authenticated/authenticated.component';
import { ConfirmationDialogComponent } from '@app/shared/components/confirmation-dialog/confirmation-dialog.component';
import { ProcessManualSyncBadgeComponent } from '@app/shared/components/process-manual-sync-badge/process-manual-sync-badge.component';
import { Observable } from 'rxjs';
import { isSemaphorePaused, getSemaphorePauseMessage } from '@app/core/utils/process-semaphore.util';
import { isPausedProcessStatusLabel } from '@app/core/utils/process-paused.util';
import type { ProcessSemaphore } from '@app/core/models/process/process.model';

@Component({
  selector: 'app-gestion-procesos',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    TranslocoPipe,
    // TODO(app-user filters): reactivar DateRangePickerComponent
    // DateRangePickerComponent,
    DashboardStatsCardsComponent,
    NotificationsDrawerComponent,
    ProcessNumberPipe,
    ProcessAlertTooltipComponent,
    RoleSelectionModalComponent,
    ConfirmationDialogComponent,
    ProcessManualSyncBadgeComponent,
    ManualRegistrationRequestsModalComponent,
    ManualRegistrationDetailsModalComponent,
    ProcessExportModalComponent,
  ],
  templateUrl: './gestion-procesos.component.html',
  styleUrls: ['./gestion-procesos.component.scss'],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GestionProcesosComponent {
  private _processService = inject(ProcessService);
  private _processRefresh = inject(ProcessRefreshService);
  private _quotaService = inject(ProcessQuotaService);
  private _dashboardService = inject(DashboardService);
  private _router = inject(Router);
  private _activatedRoute = inject(ActivatedRoute);
  private _fb = inject(FormBuilder);
  private _notificationService = inject(NotificationService);
  private _destroyRef = inject(DestroyRef);
  protected readonly Array = Array;
  private _transloco = inject(TranslocoService);
  private _layout = inject(AuthenticatedLayoutComponent, { optional: true });
  private _exportTracker = inject(ProcessExportTrackerService);

  readonly stats = this._dashboardService.stats;
  readonly statsLoading = this._dashboardService.isLoading;
  readonly statsError = this._dashboardService.error;

  readonly quota = this._quotaService.quota;
  readonly quotaLoading = this._quotaService.isLoading;
  readonly quotaTone = this._quotaService.tone;
  readonly quotaUsagePercent = this._quotaService.usagePercent;
  readonly canAddProcess = this._quotaService.canAddProcess;

  private _drawerState = inject(NotificationsDrawerStateService);

  // State
  public processes = signal<Process[]>([]);
  public loading = signal<boolean>(false);
  public pagination = signal<ProcessResponseMeta | null>(null);

  // Selection
  public selectedProcessIds = signal<Set<string>>(new Set());
  public isAllSelected = computed(() => {
    const list = this.processes();
    if (list.length === 0) return false;
    const selected = this.selectedProcessIds();
    return list.every(p => selected.has(p.id));
  });
  public selectedCount = computed(() => this.selectedProcessIds().size);

  // Modal state
  public isModalOpen = signal<boolean>(false);
  public submitting = signal<boolean>(false);
  public error = signal<string | null>(null);

  // Info modal state (for multiple instances or private processes)
  public isInfoModalOpen = signal<boolean>(false);
  public infoModalData = signal<CreateProcessResponse | null>(null);
  public copiedMessage = signal<string | null>(null);
  /** Control de la modal de leyenda en mobile */
  public showLegendModal = signal<boolean>(false);

  // Bulk Edit Session State
  public isBulkRoleModalOpen = signal(false);
  public bulkUpdateResult = signal<import('@app/core/models/process/process.model').BulkRoleUpdateResponse | null>(null);
  public isBulkResultModalOpen = signal(false);

  // Single-process role modal (from table "Vincular rol")
  public isRoleModalOpen = signal(false);
  public roleModalProcessId = signal<string | null>(null);
  public isManualRegistrationModalOpen = signal(false);
  public isManualRegistrationDetailsOpen = signal(false);
  public manualRegistrationDraft = signal<CreateProcessResponse | null>(null);

  // Delete confirmation
  public deleteConfirmOpen = signal(false);
  public deleteMode = signal<'single' | 'bulk' | 'all'>('bulk');
  public deleteTargetId = signal<string | null>(null);
  public deleting = signal(false);
  public toastVisible = signal(false);
  public toastType = signal<'success' | 'error' | 'info'>('success');
  public toastMessage = signal('');

  readonly exportTracking = this._exportTracker.tracking;
  readonly exportModalOpen = signal(false);
  readonly exportModalTab = signal<'config' | 'history'>('config');
  readonly exportFilters = signal<ProcessFilter>({});
  readonly exportHighlightId = signal<string | null>(null);
  readonly exportRequestId = signal(0);

  public deleteConfirmTitle = computed(() => {
    const mode = this.deleteMode();
    if (mode === 'all') return this._transloco.translate('gestionProcesos.delete.confirmTitleAll');
    if (mode === 'single') return this._transloco.translate('gestionProcesos.delete.confirmTitle');
    return this._transloco.translate('gestionProcesos.delete.confirmTitleBulk');
  });

  public deleteConfirmMessage = computed(() => {
    const mode = this.deleteMode();
    if (mode === 'all') return this._transloco.translate('gestionProcesos.delete.confirmAll');
    if (mode === 'single') return this._transloco.translate('gestionProcesos.delete.confirmSingle');
    return this._transloco.translate('gestionProcesos.delete.confirmBulk', { count: this.selectedCount() });
  });

  public deleteConfirmLabel = computed(() =>
    this.deleteMode() === 'all'
      ? this._transloco.translate('gestionProcesos.delete.confirmLabelAll')
      : this._transloco.translate('gestionProcesos.delete.confirmLabel')
  );

  // Roles for selection
  public readonly roles = [
    { value: 'plaintiff', label: 'Demandante' },
    { value: 'defendant', label: 'Demandado' },
  ];

  // Add process form
  public addProcessForm: FormGroup = this._fb.group({
    process_number: ['', [Validators.required, this.validateProcessNumber]],
    lawyer_role: ['', [Validators.required]],
  });

  // Filter form
  public filterForm: FormGroup = this._fb.group({
    process_number: [''],
    court: [''],
    process_class: [''],
    plaintiff: [''],
    defendant: [''],
    other_subjects: [''],
    status: [''],
    has_multiple_instances: [null as boolean | null],
    lawyer_role: [''],
    severity_color: [''],
    /** '' | 'true' | 'false' */
    removed_from_judicial_branch: [''],
    process_date_range: [null as DateRange | null],
    created_at_range: [null as DateRange | null],
    last_api_update_range: [null as DateRange | null],
  });

  /** IDs de procesos con fila expandida (mostrar instancias) */
  public expandedProcessIds = signal<Set<string>>(new Set());
  /** ID de la fila bajo el cursor: process.id (fila principal) o instance.id (fila instancia) */
  public hoveredRowId = signal<string | null>(null);

  // Filter Visibility
  public showFilters = signal<boolean>(false);
  /** Semaphore color currently applied (`red` | `yellow` | `green` | `none` | `suspended`). */
  public activeSeverityColor = signal<string | null>(null);

  /**
   * Toggle filter visibility
   */
  public toggleFilters(): void {
    this.showFilters.update(v => !v);
    if (this.showFilters()) {
      setTimeout(() => {
        document.getElementById('filters-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  }

  public closeFilters(): void {
    this.showFilters.set(false);
  }

  // Table columns
  public columns: DataTableColumn[] = [
    {
      key: 'process_number',
      label: 'gestionProcesos.table.processNumber',
      width: 'max-content',
      align: 'left',
      sortable: true,
    },
    {
      key: 'court',
      label: 'gestionProcesos.table.court',
      width: '500px',
      sortable: true,
    },
    {
      key: 'process_class',
      label: 'gestionProcesos.table.processClass',
      width: '200px',
    },
    {
      key: 'status_label',
      label: 'gestionProcesos.table.status',
      width: '120px',
      align: 'center',
    },
    {
      key: 'plaintiff',
      label: 'gestionProcesos.table.plaintiff',
      width: '200px',
    },
    {
      key: 'defendant',
      label: 'gestionProcesos.table.defendant',
      width: '200px',
    },
    {
      key: 'other_subjects',
      label: 'gestionProcesos.table.otherSubjects',
      width: '200px',
    },
    {
      key: 'has_multiple_instances',
      label: 'gestionProcesos.table.multipleInstances',
      width: '150px',
      align: 'center',
      render: (value: boolean) => value ? 'Sí' : 'No',
    },
    {
      key: 'created_at',
      label: 'gestionProcesos.table.processDate',
      width: '120px',
      align: 'center',
    },
    {
      key: 'last_activity_date',
      label: 'gestionProcesos.table.lastActivityDate',
      width: '120px',
      align: 'center',
    },
  ];

  constructor() {
    this._layout?.syncPageTitleFromRouter();
    afterNextRender(() => this._layout?.syncPageTitleFromRouter());

    this._loadFiltersFromQueryParams();
    this._openExportHistoryFromQuery(this._activatedRoute.snapshot.queryParamMap);
    this.loadProcesses();
    this._quotaService.loadQuota();

    // Subscribe to process refresh events (WebSocket notifications)
    this._notificationService.refreshProcesses$
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => {
        console.log('Refreshing process list because of a notification...');
        this.loadProcesses(this.pagination()?.current_page || 1, this.pagination()?.per_page || 20);
      });

    this._notificationService.manualRegistrationDetailsRequired$
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((payload) => {
        this._openManualRegistrationDetails({
          message: payload.description ?? '',
          status: 'manual_registration_required',
          reason: payload.reason,
          reason_label: payload.reason_label,
          process_number: payload.process_number,
          lawyer_role: payload.lawyer_role,
          requires_details: true,
        });
      });

    this._activatedRoute.queryParamMap
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((params) => {
        this._openManualRegistrationFromQuery(params);
        this._openExportHistoryFromQuery(params);
      });

    // Suspension completed (or other views) → soft-update matching row status
    this._processRefresh.refreshed$
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((processId) => {
        this._refreshProcessRowStatus(processId);
      });
  }

  private _refreshProcessRowStatus(processId: string): void {
    this._processService.getProcessDetail(processId).subscribe({
      next: (response) => {
        const updated = response.process;
        this.processes.update((list) =>
          list.map((process) => {
            if (process.id === processId) {
              return {
                ...process,
                status: updated.status,
                status_label: updated.status_label,
                alert_level: updated.alert_level,
                semaphore: updated.semaphore ?? null,
              };
            }
            if (process.instances?.some((inst) => inst.id === processId)) {
              return {
                ...process,
                instances: process.instances!.map((inst) =>
                  inst.id === processId
                    ? {
                        ...inst,
                        status: updated.status,
                        status_label: updated.status_label,
                        alert_level: updated.alert_level,
                        semaphore: updated.semaphore ?? null,
                      }
                    : inst
                ),
              };
            }
            return process;
          })
        );
        const { page: _page, per_page: _perPage, ...statsFilters } = this._buildProcessFilters();
        this._dashboardService.loadStats(statsFilters);
        this._quotaService.loadQuota();
      },
      error: () => {
        // Ignore — list can be refreshed manually
      },
    });
  }

  /**
   * Load filters from query params
   */
  private _loadFiltersFromQueryParams(): void {
    const queryParams = this._activatedRoute.snapshot.queryParams;

    // Helper to check if a value is valid (not null, not "null" string, not empty)
    const isValidValue = (value: any): boolean => {
      return value !== null && value !== undefined && value !== '' && value !== 'null';
    };

    // Apply query params to form - only if they have valid values
    if (isValidValue(queryParams['process_number'])) {
      this.filterForm.patchValue({ process_number: queryParams['process_number'] });
    }
    if (isValidValue(queryParams['court'])) {
      this.filterForm.patchValue({ court: queryParams['court'] });
    }
    if (isValidValue(queryParams['process_class'])) {
      this.filterForm.patchValue({ process_class: queryParams['process_class'] });
    }
    if (isValidValue(queryParams['plaintiff'])) {
      this.filterForm.patchValue({ plaintiff: queryParams['plaintiff'] });
    }
    if (isValidValue(queryParams['defendant'])) {
      this.filterForm.patchValue({ defendant: queryParams['defendant'] });
    }
    if (isValidValue(queryParams['other_subjects'])) {
      this.filterForm.patchValue({ other_subjects: queryParams['other_subjects'] });
    }
    if (isValidValue(queryParams['status'])) {
      this.filterForm.patchValue({ status: queryParams['status'] });
    }
    if (isValidValue(queryParams['has_multiple_instances'])) {
      this.filterForm.patchValue({ has_multiple_instances: queryParams['has_multiple_instances'] === 'true' });
    }
    if (isValidValue(queryParams['lawyer_role'])) {
      this.filterForm.patchValue({ lawyer_role: queryParams['lawyer_role'] });
    }
    if (isValidValue(queryParams['severity_color'])) {
      this.filterForm.patchValue({ severity_color: queryParams['severity_color'] });
      this.activeSeverityColor.set(queryParams['severity_color']);
    }
    if (isValidValue(queryParams['removed_from_judicial_branch'])) {
      const raw = queryParams['removed_from_judicial_branch'];
      this.filterForm.patchValue({
        removed_from_judicial_branch:
          raw === 'true' || raw === '1' ? 'true' : raw === 'false' || raw === '0' ? 'false' : '',
      });
    }
    // Load date ranges from query params - only if they have valid values
    if (isValidValue(queryParams['process_date_from']) || isValidValue(queryParams['process_date_to'])) {
      const dateRange: DateRange = {
        from: isValidValue(queryParams['process_date_from']) ? queryParams['process_date_from'] : null,
        to: isValidValue(queryParams['process_date_to']) ? queryParams['process_date_to'] : null,
      };
      this.filterForm.patchValue({ process_date_range: dateRange });
    }
    if (isValidValue(queryParams['created_at_from']) || isValidValue(queryParams['created_at_to'])) {
      const dateRange: DateRange = {
        from: isValidValue(queryParams['created_at_from']) ? queryParams['created_at_from'] : null,
        to: isValidValue(queryParams['created_at_to']) ? queryParams['created_at_to'] : null,
      };
      this.filterForm.patchValue({ created_at_range: dateRange });
    }
    if (isValidValue(queryParams['last_api_update_from']) || isValidValue(queryParams['last_api_update_to'])) {
      const dateRange: DateRange = {
        from: isValidValue(queryParams['last_api_update_from']) ? queryParams['last_api_update_from'] : null,
        to: isValidValue(queryParams['last_api_update_to']) ? queryParams['last_api_update_to'] : null,
      };
      this.filterForm.patchValue({ last_api_update_range: dateRange });
    }
  }

  /**
   * Update query params with current filters
   */
  private _updateQueryParams(filters: ProcessFilter, includePage: boolean = false, page: number = 1): void {
    const queryParams: Record<string, string> = {};

    // Only add params if they have actual values (not null, not empty, not undefined)
    if (filters.process_number && filters.process_number.trim()) {
      queryParams['process_number'] = filters.process_number;
    }
    if (filters.court && filters.court.trim()) {
      queryParams['court'] = filters.court;
    }
    if (filters.process_class && filters.process_class.trim()) {
      queryParams['process_class'] = filters.process_class;
    }
    if (filters.plaintiff && filters.plaintiff.trim()) {
      queryParams['plaintiff'] = filters.plaintiff;
    }
    if (filters.defendant && filters.defendant.trim()) {
      queryParams['defendant'] = filters.defendant;
    }
    if (filters.other_subjects && filters.other_subjects.trim()) {
      queryParams['other_subjects'] = filters.other_subjects;
    }
    if (filters.status && filters.status.trim()) {
      queryParams['status'] = filters.status;
    }
    if (filters.has_multiple_instances !== undefined && filters.has_multiple_instances !== null) {
      queryParams['has_multiple_instances'] = filters.has_multiple_instances.toString();
    }
    if (filters.lawyer_role && filters.lawyer_role.trim()) {
      queryParams['lawyer_role'] = filters.lawyer_role;
    }
    if (filters.severity_color && filters.severity_color.trim()) {
      queryParams['severity_color'] = filters.severity_color;
    }
    if (filters.removed_from_judicial_branch === true) {
      queryParams['removed_from_judicial_branch'] = 'true';
    } else if (filters.removed_from_judicial_branch === false) {
      queryParams['removed_from_judicial_branch'] = 'false';
    }
    if (filters.process_date_from && filters.process_date_from.trim()) {
      queryParams['process_date_from'] = filters.process_date_from;
    }
    if (filters.process_date_to && filters.process_date_to.trim()) {
      queryParams['process_date_to'] = filters.process_date_to;
    }
    if (filters.created_at_from && filters.created_at_from.trim()) {
      queryParams['created_at_from'] = filters.created_at_from;
    }
    if (filters.created_at_to && filters.created_at_to.trim()) {
      queryParams['created_at_to'] = filters.created_at_to;
    }
    if (filters.last_api_update_from && filters.last_api_update_from.trim()) {
      queryParams['last_api_update_from'] = filters.last_api_update_from;
    }
    if (filters.last_api_update_to && filters.last_api_update_to.trim()) {
      queryParams['last_api_update_to'] = filters.last_api_update_to;
    }

    if (includePage && page > 1) {
      queryParams['page'] = page.toString();
    }

    // Build final params - only include params with actual values
    // When we pass only the params we want, Angular Router will replace ALL query params
    // This means params not in this object will be automatically removed
    const finalParams: Record<string, string> = { ...queryParams };

    // Add page if needed
    if (includePage && page > 1) {
      finalParams['page'] = page.toString();
    }

    // Navigate - Angular Router will replace all query params with only those in finalParams
    // This automatically removes any params not in finalParams (including "null" strings)
    this._router.navigate([], {
      relativeTo: this._activatedRoute,
      queryParams: finalParams,
      replaceUrl: true,
    });
  }

  /**
   * Build API filters from the current form (without empty values).
   */
  private _buildProcessFilters(page: number = 1, perPage: number = 20): ProcessFilter {
    const formValue = this.filterForm.value;
    const processDateRange: DateRange | null = formValue.process_date_range;
    const createdAtRange: DateRange | null = formValue.created_at_range;
    const lastApiUpdateRange: DateRange | null = formValue.last_api_update_range;

    const filters: ProcessFilter = {
      process_number: formValue.process_number?.trim() || undefined,
      court: formValue.court?.trim() || undefined,
      process_class: formValue.process_class?.trim() || undefined,
      plaintiff: formValue.plaintiff?.trim() || undefined,
      defendant: formValue.defendant?.trim() || undefined,
      other_subjects: formValue.other_subjects?.trim() || undefined,
      status: formValue.status?.trim() || undefined,
      has_multiple_instances: formValue.has_multiple_instances !== null && formValue.has_multiple_instances !== '' ? formValue.has_multiple_instances : undefined,
      lawyer_role: formValue.lawyer_role?.trim() || undefined,
      severity_color: formValue.severity_color?.trim() || undefined,
      removed_from_judicial_branch:
        formValue.removed_from_judicial_branch === 'true'
          ? true
          : formValue.removed_from_judicial_branch === 'false'
            ? false
            : undefined,
      process_date_from: processDateRange?.from && processDateRange.from.trim() ? processDateRange.from : undefined,
      process_date_to: processDateRange?.to && processDateRange.to.trim() ? processDateRange.to : undefined,
      created_at_from: createdAtRange?.from && createdAtRange.from.trim() ? createdAtRange.from : undefined,
      created_at_to: createdAtRange?.to && createdAtRange.to.trim() ? createdAtRange.to : undefined,
      last_api_update_from: lastApiUpdateRange?.from && lastApiUpdateRange.from.trim() ? lastApiUpdateRange.from : undefined,
      last_api_update_to: lastApiUpdateRange?.to && lastApiUpdateRange.to.trim() ? lastApiUpdateRange.to : undefined,
      page,
      per_page: perPage,
    };

    Object.keys(filters).forEach((key) => {
      const value = filters[key as keyof ProcessFilter];
      if (value === '' || value === null || value === undefined) {
        delete filters[key as keyof ProcessFilter];
      }
    });

    return filters;
  }

  /**
   * Load processes with current filters
   */
  loadProcesses(page: number = 1, perPage: number = 20): void {
    this.loading.set(true);

    const filters = this._buildProcessFilters(page, perPage);
    this.activeSeverityColor.set(filters.severity_color?.trim() || null);

    this._updateQueryParams(filters, false);
    // Dashboard stats must follow the same active filters (without pagination)
    const { page: _page, per_page: _perPage, ...statsFilters } = filters;
    this._dashboardService.loadStats(statsFilters);

    this._processService.getProcesses(filters).subscribe({
      next: (response) => {
        this.processes.set(response.data);
        this.pagination.set({
          current_page: response.current_page,
          per_page: response.per_page,
          total: response.total,
          last_page: response.last_page,
          from: response.from,
          to: response.to,
        });
        this.loading.set(false);
      },
      error: (error) => {
        console.error('Error loading processes:', error);
        this.loading.set(false);
      },
    });
  }

  /**
   * Handle search
   */
  onSearch(): void {
    this.loadProcesses(1, this.pagination()?.per_page || 20);
  }

  /**
   * Apply or toggle semaphore filter from stats panel
   */
  onSemaphoreFilter(color: SemaphoreColor): void {
    const current = this.filterForm.get('severity_color')?.value;
    const next = current === color ? '' : color;
    this.filterForm.patchValue({ severity_color: next });
    this.activeSeverityColor.set(next || null);
    this.onSearch();
  }

  onStatsCardClick(type: DashboardStatsCardType): void {
    if (type === 'pending_manual_registrations') {
      this.isManualRegistrationModalOpen.set(true);
    }
  }

  closeManualRegistrationModal(): void {
    this.isManualRegistrationModalOpen.set(false);
  }

  openExportModal(tab: 'config' | 'history', highlightId: string | null = null): void {
    const { page: _page, per_page: _perPage, ...filters } = this._buildProcessFilters();
    this.exportFilters.set(filters);
    this.exportHighlightId.set(highlightId);
    this.exportModalTab.set(tab);
    this.exportRequestId.update((value) => value + 1);
    this.exportModalOpen.set(true);
  }

  closeExportModal(): void {
    this.exportModalOpen.set(false);
  }

  private _openExportHistoryFromQuery(params: ParamMap): void {
    if (params.get('exports') !== '1') return;
    this.openExportModal('history', params.get('export'));
    this._router.navigate([], {
      relativeTo: this._activatedRoute,
      queryParams: { exports: null, export: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private _openManualRegistrationDetails(
    response: CreateProcessResponse,
    processNumber?: string,
    lawyerRole?: string
  ): void {
    this.closeAddProcessModal();
    this.manualRegistrationDraft.set({
      ...response,
      process_number: response.process_number || processNumber,
      lawyer_role: response.lawyer_role || lawyerRole,
    });
    this.isManualRegistrationDetailsOpen.set(true);
  }

  private _openManualRegistrationFromQuery(params: ParamMap): void {
    const processNumber = params.get('manual_process_number');
    if (params.get('manual_registration') !== '1' || !processNumber) {
      return;
    }

    this._openManualRegistrationDetails({
      message: '',
      status: 'manual_registration_required',
      reason: params.get('manual_reason') ?? undefined,
      process_number: processNumber,
      lawyer_role: params.get('manual_lawyer_role') ?? undefined,
      requires_details: true,
    });

    this._router.navigate([], {
      relativeTo: this._activatedRoute,
      queryParams: {
        manual_registration: null,
        manual_process_number: null,
        manual_reason: null,
        manual_lawyer_role: null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  closeManualRegistrationDetails(): void {
    this.isManualRegistrationDetailsOpen.set(false);
    this.manualRegistrationDraft.set(null);
  }

  onManualRegistrationSubmitted(response: CreateManualRegistrationRequestResponse): void {
    this.closeManualRegistrationDetails();
    const message =
      response.message?.trim() ||
      this._transloco.translate('gestionProcesos.addProcess.manualReview.message');
    this._showToast('info', message, 8000);
    this._reloadDashboardStats();
  }

  private _reloadDashboardStats(): void {
    const { page: _page, per_page: _perPage, ...statsFilters } = this._buildProcessFilters();
    this._dashboardService.loadStats(statsFilters);
  }

  /**
   * Handle filter reset
   */
  onResetFilters(): void {
    this.filterForm.reset({
      process_number: '',
      court: '',
      process_class: '',
      plaintiff: '',
      defendant: '',
      other_subjects: '',
      status: '',
      has_multiple_instances: null,
      lawyer_role: '',
      severity_color: '',
      removed_from_judicial_branch: '',
      process_date_range: null,
      created_at_range: null,
      last_api_update_range: null,
    });
    this.activeSeverityColor.set(null);

    // Navigate with empty query params (no null values, just empty object)
    this._router.navigate([], {
      relativeTo: this._activatedRoute,
      queryParams: {},
      replaceUrl: true,
    });
    this.loadProcesses(1, this.pagination()?.per_page || 20);
  }

  /**
   * Handle page change
   */
  onPageChange(event: { page: number; perPage: number }): void {
    this.loadProcesses(event.page, event.perPage);
  }

  /**
   * Expandir/colapsar fila de proceso (solo cuando tiene múltiples instancias)
   */
  toggleExpand(process: Process): void {
    if (!process.has_multiple_instances || !process.instances?.length) return;
    const next = new Set(this.expandedProcessIds());
    if (next.has(process.id)) {
      next.delete(process.id);
    } else {
      next.add(process.id);
    }
    this.expandedProcessIds.set(next);
  }

  /**
   * Navegar al detalle del proceso (doble clic en fila principal o en instancia)
   */
  onRowDblClick(row: Process | ProcessInstance): void {
    this._router.navigate(['/gestion-procesos', row.id]);
  }

  /**
   * Indica si la fila del proceso está expandida
   */
  isExpanded(process: Process): boolean {
    return this.expandedProcessIds().has(process.id);
  }

  /**
   * Cantidad de instancias de un proceso.
   * Si no hay arreglo de instancias, se asume 1 (la instancia principal).
   */
  getInstanceCount(process: Process): number {
    if (process.instances && process.instances.length > 0) return process.instances.length;
    return 1;
  }

  /**
   * Helper para mostrar demandante/demandado: texto principal, (+N) en accent y tooltip ordenado
   */
  getPartyDisplay(list: string[] | null | undefined): { mainText: string; extraCount: number; tooltipText: string; fullList: string[] } {
    const arr = list?.filter(Boolean) ?? [];
    if (arr.length === 0) return { mainText: '', extraCount: 0, tooltipText: '', fullList: [] };
    const mainText = arr[0];
    const extraCount = arr.length - 1;
    const tooltipText = arr.map((name, i) => `${i + 1}. ${name}`).join('\n');
    return { mainText, extraCount, tooltipText, fullList: arr };
  }

  getOthersList(row: { others?: string[]; other_subject?: string | null }): string[] {
    if (row.others?.length) {
      return row.others;
    }
    const single = row.other_subject?.trim();
    return single ? [single.replace(/\s*\(\+\d+\)\s*$/i, '').trim()].filter(Boolean) : [];
  }

  /**
   * Valor de celda para una fila (proceso o instancia)
   */
  getProcessCellValue(row: Process | ProcessInstance, column: DataTableColumn): string | number | boolean | null {
    const record = row as unknown as Record<string, unknown>;
    if (column.render) {
      return column.render(record[column.key], row) as string;
    }
    const value = record[column.key];
    return value != null ? value as string | number | boolean : null;
  }

  /**
   * Formatear fecha para tabla (si viene en formato ISO; si no, mostrar tal cual)
   */
  formatProcessDate(dateString: string | null | undefined): string {
    if (!dateString) return '–';
    const s = String(dateString).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const d = new Date(s);
      return isNaN(d.getTime()) ? s : d.toLocaleDateString('es-ES', { year: 'numeric', month: '2-digit', day: '2-digit' });
    }
    return s;
  }

  /** Opciones de tamaño de página para la paginación */
  pageSizeOptions = [10, 20, 25, 50, 100];

  /**
   * Números de página a mostrar en la paginación
   */
  getPageNumbers(): number[] {
    const pagination = this.pagination();
    if (!pagination) return [];
    const current = pagination.current_page;
    const last = pagination.last_page;
    const pages: number[] = [];
    let start = Math.max(1, current - 2);
    let end = Math.min(last, current + 2);
    if (end - start < 4) {
      if (start === 1) end = Math.min(last, start + 4);
      else start = Math.max(1, end - 4);
    }
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  }

  onNotificationsDrawerClosed(): void {
    this._drawerState.closeDrawer();
  }

  onNotificationRowClick(row: OrganizationNotificationRow): void {
    if (row?.process_id) {
      this._drawerState.closeDrawer();
      this._router.navigate(['/gestion-procesos', row.process_id]);
    }
  }

  /**
   * Custom validator for process number (23 digits, numeric only)
   */
  validateProcessNumber(control: AbstractControl): ValidationErrors | null {
    const value = control.value;
    if (!value) {
      return null; // Let required validator handle empty values
    }

    // Check if it's exactly 23 digits
    const numericRegex = /^\d{23}$/;
    if (!numericRegex.test(value)) {
      return { invalidProcessNumber: true };
    }

    return null;
  }

  /**
   * Open add process modal
   */
  openAddProcessModal(): void {
    this.isModalOpen.set(true);
    this.error.set(null);
    this.addProcessForm.reset();
    this._quotaService.loadQuota();
  }

  /**
   * Close add process modal
   */
  closeAddProcessModal(): void {
    this.isModalOpen.set(false);
    this.error.set(null);
    this.addProcessForm.reset();
  }

  /**
   * Submit add process form
   */
  onSubmitAddProcess(): void {
    if (this.addProcessForm.invalid) {
      this.addProcessForm.markAllAsTouched();
      return;
    }

    if (!this.canAddProcess() || this.quotaLoading()) {
      return;
    }

    this.submitting.set(true);
    this.error.set(null);

    const processNumber = this.addProcessForm.get('process_number')?.value?.trim();
    const lawyerRole = this.addProcessForm.get('lawyer_role')?.value;

    this._processService.createProcess(processNumber, lawyerRole).subscribe({
      next: (response) => {
        this.submitting.set(false);

        if (isManualRegistrationRequiredResponse(response)) {
          this._openManualRegistrationDetails(response, processNumber, lawyerRole);
          return;
        }

        if (isManualReviewResponse(response)) {
          this.closeAddProcessModal();
          const message =
            response.message?.trim() ||
            this._transloco.translate('gestionProcesos.addProcess.manualReview.message');
          this._showToast('info', message, 8000);
          this._reloadDashboardStats();
          return;
        }

        this.closeAddProcessModal();
        this._quotaService.loadQuota();

        // Always reload processes table
        this.loadProcesses(1, this.pagination()?.per_page || 20);

        // Normalizamos la respuesta por si la API retorna el nuevo formato de array o el antiguo singular
        const responseData = { ...response };
        if (response.processes && response.processes.length > 0) {
          responseData.process = response.processes[0];
          responseData.total_processes = response.total_processes ?? response.processes.length;
          responseData.registered_count = response.registered_count ?? response.processes.length;
          responseData.has_multiple_instances = response.has_multiple_instances ?? (response.processes.length > 1);
        }

        // Siempre mostramos el modal de información para que el usuario vea los detalles del radicado registrado
        this.infoModalData.set(responseData);
        this.isInfoModalOpen.set(true);
      },
      error: (error) => {
        this.submitting.set(false);
        this._quotaService.loadQuota();

        if (error.status === 202 && error.error) {
          const body = error.error as CreateProcessResponse;
          if (isManualRegistrationRequiredResponse(body)) {
            const processNumberFallback = this.addProcessForm.get('process_number')?.value?.trim();
            const lawyerRoleFallback = this.addProcessForm.get('lawyer_role')?.value;
            this._openManualRegistrationDetails(body, processNumberFallback, lawyerRoleFallback);
            return;
          }
          this.closeAddProcessModal();
          const message =
            body.message?.trim() ||
            this._transloco.translate('gestionProcesos.addProcess.manualReview.message');
          this._showToast('info', message, 8000);
          this._reloadDashboardStats();
          return;
        }

        // Handle error response (401 / 422 validation / already registered)
        if (error.error && error.error.messages && Array.isArray(error.error.messages)) {
          this.error.set(error.error.messages.join('. '));
        } else if (error.error && error.error.message) {
          this.error.set(error.error.message);
        } else {
          this.error.set('gestionProcesos.addProcess.error.generic');
        }
      },
    });
  }

  /**
   * Close info modal
   */
  closeInfoModal(): void {
    this.isInfoModalOpen.set(false);
    this.infoModalData.set(null);
  }

  /**
   * Navigate to process detail
   */
  navigateToDetail(id: string): void {
    this.closeInfoModal();
    this._router.navigate(['/gestion-procesos', id]);
  }

  /**
   * Get error message for process number field
   */
  getProcessNumberError(): string {
    const control = this.addProcessForm.get('process_number');
    if (control?.hasError('required') && control?.touched) {
      return 'gestionProcesos.addProcess.errors.required';
    }
    if (control?.hasError('invalidProcessNumber') && control?.touched) {
      return 'gestionProcesos.addProcess.errors.invalidFormat';
    }
    return '';
  }

  /**
   * Only allow numeric input
   */
  onProcessNumberInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value;
    // Remove any non-numeric characters
    const numericValue = value.replace(/\D/g, '');
    // Limit to 23 digits
    const limitedValue = numericValue.slice(0, 23);

    if (value !== limitedValue) {
      input.value = limitedValue;
      this.addProcessForm.patchValue({ process_number: limitedValue }, { emitEvent: false });
    }
  }

  /**
   * Copiar texto al portapapeles
   */
  public copyToClipboard(text: string, event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    
    if (!text) return;
    
    navigator.clipboard.writeText(text).then(() => {
      this.copiedMessage.set(this._transloco.translate('notificationsDrawer.copiedToClipboard'));
      setTimeout(() => {
        this.copiedMessage.set(null);
      }, 2000);
    }).catch(err => {
      console.error('Could not copy text: ', err);
    });
  }

  /**
   * Abre la modal de leyenda (mismo contenido que el tooltip de escritorio)
   */
  public openLegendModal(event?: MouseEvent): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.showLegendModal.set(true);
  }

  /**
   * Cierra la modal de leyenda
   */
  public closeLegendModal(): void {
    this.showLegendModal.set(false);
  }

  // --- Selección y Acciones Masivas ---

  /**
   * Alternar selección de una fila
   */
  public toggleSelect(processId: string, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    const next = new Set(this.selectedProcessIds());
    if (next.has(processId)) {
      next.delete(processId);
    } else {
      next.add(processId);
    }
    this.selectedProcessIds.set(next);
  }

  /**
   * Seleccionar/Deseleccionar todas las filas de la página actual
   */
  public toggleSelectAll(): void {
    const next = new Set(this.selectedProcessIds());
    const list = this.processes();
    const allOnPageSelected = list.every(p => next.has(p.id));

    if (allOnPageSelected) {
      list.forEach(p => next.delete(p.id));
    } else {
      list.forEach(p => next.add(p.id));
    }
    this.selectedProcessIds.set(next);
  }

  /**
   * Limpiar selección
   */
  public clearSelection(): void {
    this.selectedProcessIds.set(new Set());
  }

  /**
   * Abrir modal de asignación de rol para un proceso de la tabla
   */
  public openRoleModal(row: Process | ProcessInstance, event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    this.roleModalProcessId.set(row.id);
    this.isRoleModalOpen.set(true);
  }

  /**
   * Cerrar modal de asignación de rol individual
   */
  public closeRoleModal(): void {
    this.isRoleModalOpen.set(false);
    this.roleModalProcessId.set(null);
  }

  /**
   * Tras guardar el rol desde la tabla, actualiza la fila sin recargar la lista
   */
  public onRoleSaved(result: { role?: string; message?: string }): void {
    const processId = this.roleModalProcessId();
    const role = result?.role;
    this.closeRoleModal();
    if (!processId || !role) return;

    this._processService.getProcessDetail(processId).subscribe({
      next: (detail) => {
        const { lawyer_role, alert_level } = detail.process;
        this._patchProcessRoleInList(processId, lawyer_role ?? role, alert_level ?? null);
      },
      error: () => {
        this._patchProcessRoleInList(processId, role, null);
      },
    });
  }

  private _patchProcessRoleInList(
    processId: string,
    lawyerRole: string,
    alertLevel: Process['alert_level'],
  ): void {
    this.processes.update((list) =>
      list.map((p) => {
        if (p.id === processId) {
          return { ...p, lawyer_role: lawyerRole, alert_level: alertLevel };
        }
        if (p.instances?.some((inst) => inst.id === processId)) {
          return {
            ...p,
            instances: p.instances.map((inst) =>
              inst.id === processId
                ? { ...inst, lawyer_role: lawyerRole, alert_level: alertLevel }
                : inst,
            ),
          };
        }
        return p;
      }),
    );
  }

  /**
   * Abrir modal de asignación de rol masiva
   */
  public openBulkRoleModal(): void {
    if (this.selectedCount() === 0) return;
    this.isBulkRoleModalOpen.set(true);
  }

  /**
   * Al guardar el rol masivo exitosamente
   */
  public onBulkRoleSaved(result: any): void {
    this.isBulkRoleModalOpen.set(false);
    this.bulkUpdateResult.set(result);
    this.isBulkResultModalOpen.set(true);
    this.clearSelection();
    this.loadProcesses(this.pagination()?.current_page || 1, this.pagination()?.per_page || 20);
  }

  /**
   * Cerrar modal de resultados masivos
   */
  public closeBulkResultModal(): void {
    this.isBulkResultModalOpen.set(false);
    this.bulkUpdateResult.set(null);
  }

  public openDeleteSingleConfirm(process: Process, event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    this.deleteMode.set('single');
    this.deleteTargetId.set(process.id);
    this.deleteConfirmOpen.set(true);
  }

  public openDeleteBulkConfirm(): void {
    if (this.selectedCount() === 0 || this.deleting()) return;
    this.deleteMode.set('bulk');
    this.deleteTargetId.set(null);
    this.deleteConfirmOpen.set(true);
  }

  public onCancelDelete(): void {
    if (this.deleting()) return;
    this.deleteConfirmOpen.set(false);
    this.deleteTargetId.set(null);
  }

  public onConfirmDelete(): void {
    if (this.deleting()) return;

    const mode = this.deleteMode();
    let request$: Observable<TrashProcessesResponse>;

    if (mode === 'all') {
      request$ = this._processService.deleteAllProcesses();
    } else if (mode === 'single') {
      const id = this.deleteTargetId();
      if (!id) return;
      request$ = this._processService.deleteProcess(id);
    } else {
      const ids = Array.from(this.selectedProcessIds());
      if (ids.length === 0) return;
      request$ = this._processService.deleteProcesses(ids);
    }

    this.deleting.set(true);
    request$.subscribe({
      next: (response) => this._onDeleteSuccess(response, mode),
      error: (error) => this._onDeleteError(error),
    });
  }

  private _onDeleteSuccess(response: TrashProcessesResponse, mode: 'single' | 'bulk' | 'all'): void {
    this.deleting.set(false);
    this.deleteConfirmOpen.set(false);
    this.deleteTargetId.set(null);

    if (response.quota) {
      this._quotaService.applyQuota(response.quota);
    } else {
      this._quotaService.loadQuota();
    }

    const count = response.trashed_count ?? (mode === 'single' ? 1 : this.selectedCount());
    const key = count === 1 ? 'gestionProcesos.delete.success' : 'gestionProcesos.delete.successPlural';
    const successMessage =
      response.message ||
      this._transloco.translate(key, { count }) ||
      'Cupos actualizados.';
    this._showToast('success', successMessage);

    this.clearSelection();

    const perPage = this.pagination()?.per_page || 20;
    if (mode === 'all') {
      this.loadProcesses(1, perPage);
      return;
    }

    let page = this.pagination()?.current_page || 1;
    const remainingOnPage = this.processes().length - count;
    if (remainingOnPage <= 0 && page > 1) {
      page -= 1;
    }
    this.loadProcesses(page, perPage);
  }

  private _onDeleteError(error: { error?: { messages?: string[]; message?: string } }): void {
    this.deleting.set(false);
    this.deleteConfirmOpen.set(false);
    const fallback = this._transloco.translate('gestionProcesos.delete.error') || 'No se pudo eliminar. Intente de nuevo.';
    const joined = Array.isArray(error.error?.messages)
      ? error.error.messages.join('. ')
      : '';
    const apiMessage = joined || error.error?.message || fallback;
    this._showToast('error', apiMessage);
  }

  private _showToast(type: 'success' | 'error' | 'info', message: string, durationMs = 4000): void {
    this.toastType.set(type);
    this.toastMessage.set(message);
    this.toastVisible.set(true);
    setTimeout(() => this.toastVisible.set(false), durationMs);
  }

  /**
   * CSS class for process/instance status badges
   */
  public getStatusBadgeClass(status: string | null | undefined): string {
    const statusLower = (status ?? '').toLowerCase();

    if (isPausedProcessStatusLabel(statusLower)) {
      return 'badge-info';
    }
    if (statusLower.includes('inactivo') || statusLower.includes('inactive')) {
      return 'badge-error';
    }
    if (statusLower.includes('activo') || statusLower.includes('active')) {
      return 'badge-success';
    }
    if (statusLower.includes('pendiente') || statusLower.includes('pending')) {
      return 'badge-warning';
    }
    if (statusLower.includes('cerrado') || statusLower.includes('closed')) {
      return 'badge-neutral';
    }

    return '';
  }

  public isSemaphorePaused(
    semaphore: ProcessSemaphore | null | undefined
  ): boolean {
    return isSemaphorePaused(semaphore);
  }

  public getSemaphorePauseMessage(
    semaphore: ProcessSemaphore | null | undefined
  ): string {
    return getSemaphorePauseMessage(
      semaphore,
      this._transloco.translate('alertSemafor.paused.message')
    );
  }
}
