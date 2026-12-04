import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, Subject, catchError, of, tap } from 'rxjs';
import { environment } from '@app/core/config/environment.config';
import { AppNotification, ManualRegistrationDetailsRequiredPayload, NotificationResponse, UnreadCountResponse } from '@app/core/models/notification/notification.model';
import { AppUserProcessExportFinishedEvent } from '@app/core/models/process/process-export.model';
import { parseProcessExportFinishedEvent } from '@app/core/utils/process-export.util';

@Injectable({
    providedIn: 'root'
})
export class NotificationService {
    private _httpClient = inject(HttpClient);

    // State
    private _notifications = signal<AppNotification[]>([]);
    private _unreadCount = signal<number>(0);
    private _newCount = signal<number>(0);

    // Events
    private _refreshProcesses$ = new Subject<void>();
    public readonly refreshProcesses$ = this._refreshProcesses$.asObservable();
    private _manualRegistrationDetailsRequired$ = new Subject<ManualRegistrationDetailsRequiredPayload>();
    public readonly manualRegistrationDetailsRequired$ = this._manualRegistrationDetailsRequired$.asObservable();
    private _processExportFinished$ = new Subject<AppUserProcessExportFinishedEvent>();
    public readonly processExportFinished$ = this._processExportFinished$.asObservable();

    public readonly notifications = this._notifications.asReadonly();
    public readonly unreadCount = this._unreadCount.asReadonly();
    public readonly newCount = this._newCount.asReadonly();

    /**
     * Fetch unread count from API
     */
    getUnreadCount(): Observable<UnreadCountResponse> {
        const url = `${environment.apiBaseUrl}/notifications/unread-count`;
        return this._httpClient.get<UnreadCountResponse>(url).pipe(
            tap(res => {
                this._unreadCount.set(res.unread_count);
                this._newCount.set(res.new_count ?? res.unread_count ?? 0);
            })
        );
    }

  /**
   * Fetch latest notifications
   */
  getNotifications(page: number = 1): Observable<NotificationResponse> {
    const url = `${environment.apiBaseUrl}/notifications?page=${page}`;
    return this._httpClient.get<NotificationResponse>(url).pipe(
      tap((res: any) => {
        // Laravel pagination response might be nested (res.data.data) or simple (res.data)
        const items = Array.isArray(res.data) ? res.data : (res.data?.data || []);

        if (page === 1) {
          this._notifications.set(items);
        } else {
          this._notifications.update(current => [...current, ...items]);
        }
      })
    );
  }

    /**
     * Mark all pending notifications as opened.
     * The backend endpoint is expected to handle opened_at.
     */
    markAllAsOpened(): Observable<unknown> {
        const url = `${environment.apiBaseUrl}/notifications/mark-all-opened`;
        const openedAt = new Date().toISOString();

        // Optimistic UI: hide "new" counter immediately
        this._newCount.set(0);
        this._notifications.update(current =>
            current.map(notification =>
                notification.opened_at ? notification : { ...notification, opened_at: openedAt }
            )
        );

        return this._httpClient.post(url, {}).pipe(
            catchError((error) => {
                console.error('Error marking notifications as opened:', error);
                this.getUnreadCount().subscribe();
                return of(null);
            })
        );
    }

    /**
     * Mark a notification as read
     */
    markAsRead(id: string): Observable<any> {
        const url = `${environment.apiBaseUrl}/notifications/${id}/read`;
        return this._httpClient.post(url, {}).pipe(
            tap(() => {
                // Update local state
                this._notifications.update(current =>
                    current.map(n => n.id === id ? { ...n, read_at: new Date().toISOString() } : n)
                );
                // Decrease unread count
                this._unreadCount.update(count => Math.max(0, count - 1));
            })
        );
    }

    /**
     * Handle incoming WebSocket notification
     */
    handleIncomingNotification(payload: any): void {
        // Detailed debug logs for troubleshooting
        console.log('--- [DEBUG] NEW NOTIFICATION RECEIVED ---');
        console.log('Full Payload Structure:', JSON.stringify(payload, null, 2));

        // Prefer semantic type in data (e.g. action-documents) over broadcast class name
        const broadcastType = payload.type || payload.notification_type;
        const semanticType =
            payload.data?.type ||
            payload.data?.notification_type ||
            payload.notification_type;
        const businessType = semanticType || broadcastType;
        const status = payload.status || payload.data?.status;

        console.log('--- [DEBUG] EXTRACTED VALUES ---');
        console.log('Business Type:', businessType);
        console.log('Broadcast Type:', broadcastType);
        console.log('Status:', status);
        console.log('-----------------------------------------');

        const newNotification: AppNotification = {
            id: payload.id || payload.data?.id,
            type: broadcastType || businessType || 'BroadcastNotificationCreated',
            notifiable_type: '',
            notifiable_id: '',
            data: {
                title: payload.title || payload.data?.title,
                description: payload.description || payload.data?.description,
                type: businessType,
                id: payload.id_resource || payload.id || payload.data?.id,
                status: status,
                process_id: payload.process_id || payload.data?.process_id,
                process_number: payload.process_number || payload.data?.process_number,
                reason: payload.reason || payload.data?.reason,
                reason_label: payload.reason_label || payload.data?.reason_label,
                lawyer_role: payload.lawyer_role || payload.data?.lawyer_role,
                requires_details: payload.requires_details ?? payload.data?.requires_details,
                action_id: payload.action_id || payload.data?.action_id,
                media_id: payload.media_id ?? payload.data?.media_id,
                original_filename:
                  payload.original_filename ||
                  payload.data?.original_filename ||
                  payload.filename ||
                  payload.data?.filename,
                filename: payload.filename || payload.data?.filename,
                task_id: payload.task_id || payload.data?.task_id,
                digest_id: payload.digest_id || payload.data?.digest_id,
                export_id: payload.export_id || payload.data?.export_id,
                format: payload.format ?? payload.data?.format,
                row_count: payload.row_count ?? payload.data?.row_count,
                action_row_count: payload.action_row_count ?? payload.data?.action_row_count,
                downloadable: payload.downloadable ?? payload.data?.downloadable,
                download_url: payload.download_url ?? payload.data?.download_url,
                file_name: payload.file_name ?? payload.data?.file_name,
                error_message: payload.error_message ?? payload.data?.error_message,
            },
            read_at: null,
            created_at: new Date().toISOString(),
            created_at_human: 'Justo ahora'
        };

        // Update state live
        this._notifications.update(current => [newNotification, ...current]);
        this._unreadCount.update(count => count + 1);
        this._newCount.update(count => count + 1);

        /**
         * Refresh Logic
         * Trigger refresh for judicial updates or completed imports
         */
        const typesToRefresh = [
            'ProcessImportFinished',
            'JudicialActionDetected',
            'ConsolidatedJudicialActions',
            'import-report',
            'new-action',
            'alert-keyword',
            'actuacion_alerta',
            'actuacion',
            'actuacion_documento',
            'action-documents',
            'action_documents',
            'new-documents',
            'new_documents',
            'ActionDocumentsAvailable',
        ];

        const shouldRefresh =
            typesToRefresh.includes(businessType) ||
            typesToRefresh.includes(broadcastType);
        console.log(`[DEBUG] Result: shouldRefresh = ${shouldRefresh}`);

        if (shouldRefresh) {
            // Small delay to ensure DB consistency on backend before fetching
            setTimeout(() => {
                console.log('[DEBUG] Refreshing frontend data...');
                this._refreshProcesses$.next();
            }, 800);
        }

        const processNumber = payload.process_number || payload.data?.process_number;
        const isManualDetailsRequired =
            businessType === 'manual-registration-details-required' ||
            broadcastType === 'ManualRegistrationDetailsRequired';

        if (isManualDetailsRequired && processNumber) {
            this._manualRegistrationDetailsRequired$.next({
                process_number: processNumber,
                reason: payload.reason || payload.data?.reason,
                reason_label: payload.reason_label || payload.data?.reason_label,
                lawyer_role: payload.lawyer_role || payload.data?.lawyer_role,
                description: payload.description || payload.data?.description,
            });
        }

        const exportEvent = parseProcessExportFinishedEvent(payload);
        if (exportEvent && (exportEvent.status === 'completed' || exportEvent.status === 'failed')) {
            this._processExportFinished$.next(exportEvent);
        }
    }
}
