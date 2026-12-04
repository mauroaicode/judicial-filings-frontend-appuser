import { Component, effect, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { TranslocoService } from '@jsverse/transloco';
import { AuthService } from '@app/core/auth/auth.service';
import { WebsocketService } from '@app/core/services/websocket/websocket.service';
import { NotificationService } from '@app/core/services/notification/notification.service';
import { AppUserProcessExportFormat } from '@app/core/models/process/process-export.model';
import { ProcessExportTrackerService } from '@app/core/services/process/process-export-tracker.service';
import {
    isProcessExportFinishedPayload,
    resolveExportFormat,
    resolveExportMessage,
} from '@app/core/utils/process-export.util';

interface Toast {
    id: string;
    title: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
    actionLabel?: string;
    onAction?: () => void;
}

/**
 * Component to handle real-time notifications via WebSockets.
 */
@Component({
    selector: 'app-notifications',
    standalone: true,
    imports: [CommonModule],
    template: `
        <!-- Toast Container -->
        <div class="toast toast-bottom toast-end z-[10050] p-4 pointer-events-none">
            @for (toast of toasts(); track toast.id) {
                <div
                    class="alert bg-base-100 border-l-4 shadow-xl rounded-lg grid-cols-[auto_1fr_auto] w-80 sm:w-96 mb-2 animate-slide-in pointer-events-auto"
                    [class.border-success]="toast.tone === 'success'"
                    [class.border-error]="toast.tone === 'error'"
                    [class.border-info]="toast.tone === 'info'"
                    [class.border-base-content]="!toast.tone">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" class="stroke-current shrink-0 w-6 h-6">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                    </svg>

                    <div class="flex flex-col gap-1 w-full overflow-hidden">
                        <h3 class="font-bold text-sm text-base-content">{{ toast.title }}</h3>
                        <div class="text-xs text-base-content/80 leading-snug" [title]="toast.message">{{ toast.message }}</div>
                        @if (toast.actionLabel) {
                            <button type="button" class="btn btn-xs btn-primary w-fit rounded-lg normal-case mt-1" (click)="runToastAction(toast)">
                                {{ toast.actionLabel }}
                            </button>
                        }
                    </div>

                    <button type="button" class="btn btn-xs btn-ghost btn-circle text-base-content" (click)="removeToast(toast.id)">
                        ✕
                    </button>
                </div>
            }
        </div>
    `,
    styles: [`
        .animate-slide-in {
            animation: slideIn 0.3s ease-out forwards;
        }
        @keyframes slideIn {
            0% { transform: translateX(100%); opacity: 0; }
            100% { transform: translateX(0); opacity: 1; }
        }
    `]
})
export class NotificationsComponent implements OnInit, OnDestroy {
    private _authService = inject(AuthService);
    private _websocketService = inject(WebsocketService);
    private _notificationService = inject(NotificationService);
    private _exportTracker = inject(ProcessExportTrackerService);
    private _transloco = inject(TranslocoService);

    private _channels: string[] = [];
    public toasts = signal<Toast[]>([]);

    constructor() {
        this._exportTracker.toasts$.pipe(takeUntilDestroyed()).subscribe((toast) => {
            this.showToast(toast.title, toast.message, {
                tone: toast.tone,
                actionLabel: toast.actionLabel,
                durationMs: toast.durationMs,
                onAction: toast.action && toast.exportId
                    ? () => this._runExportAction(toast.action!, toast.exportId!, toast.fileName, toast.format)
                    : undefined,
            });
        });

        this._exportTracker.terminal$.pipe(takeUntilDestroyed()).subscribe((event) => {
            if (event.status !== 'completed' && event.status !== 'failed') return;
            if (!this._exportTracker.claimToast(event.export_id, event.status)) return;

            const format = resolveExportFormat(event.format, event.file_name);

            if (event.status === 'completed') {
                this._exportTracker.pushToast({
                    tone: 'success',
                    title: this._transloco.translate(
                        format === 'pdf'
                            ? 'gestionProcesos.export.readyTitlePdf'
                            : 'gestionProcesos.export.readyTitleXlsx',
                    ),
                    message: this._transloco.translate('gestionProcesos.export.ready', {
                        processes: event.row_count ?? 0,
                    }),
                    actionLabel: event.downloadable
                        ? this._transloco.translate(
                            format === 'pdf'
                                ? 'gestionProcesos.export.downloadPdf'
                                : 'gestionProcesos.export.downloadXlsx',
                        )
                        : undefined,
                    action: event.downloadable ? 'download' : undefined,
                    exportId: event.export_id,
                    fileName: event.file_name,
                    format,
                    durationMs: 15000,
                });
                return;
            }

            this._exportTracker.pushToast({
                tone: 'error',
                title: this._transloco.translate(
                    format === 'pdf'
                        ? 'gestionProcesos.export.failedTitlePdf'
                        : 'gestionProcesos.export.failedTitleXlsx',
                ),
                message: resolveExportMessage(
                    event.error_message,
                    this._transloco.translate('gestionProcesos.export.failed'),
                ),
                durationMs: 12000,
            });
        });

        effect(() => {
            const user = this._authService.user();
            const awaitingTwoFactor = this._authService.isAwaitingTwoFactor();
            if (user && !awaitingTwoFactor) {
                this._websocketService.connect();
                this._subscribeToChannels(user);
                this._loadInitialData();
            } else {
                this._unsubscribeFromChannels();
                if (!this._authService.accessToken) {
                    this._websocketService.disconnect();
                }
            }
        });
    }

    ngOnInit(): void {
        // Initialization handled by the effect block
    }

    ngOnDestroy(): void {
        this._unsubscribeFromChannels();
    }

    /**
     * Load initial unread count
     */
    private _loadInitialData(): void {
        this._notificationService.getUnreadCount().subscribe();
    }

    /**
     * Subscribe to relevant private channels
     *
     * @param user The current authenticated user
     */
    private _subscribeToChannels(user: any): void {
        this._unsubscribeFromChannels();

        const userId = user.id;

        if (userId) {
            const userChannel = `Src.Domain.AppUser.Models.AppUser.${userId}`;
            console.log(`Subscribing to admin notification channel: ${userChannel}`);

            // Listen for Laravel Broadcast Notifications
            this._websocketService.listenPrivate(
                userChannel,
                '.Illuminate\\Notifications\\Events\\BroadcastNotificationCreated',
                (data: any) => {
                    this._notificationService.handleIncomingNotification(data);
                    if (isProcessExportFinishedPayload(data)) return;
                    this.showToast(data.title || 'Nueva Notificación', data.description || 'Tienes una nueva actualización.');
                }
            );

            this._channels.push(userChannel);
        }
    }

    /**
     * Unsubscribe from all active channels
     */
    private _unsubscribeFromChannels(): void {
        if (this._channels.length > 0) {
            this._channels.forEach(channel => {
                console.log(`Leaving channel: ${channel}`);
                this._websocketService.leave(channel);
            });
            this._channels = [];
        }
    }

    /**
     * Show a toast notification and auto-remove it.
     */
    showToast(
        title: string,
        message: string,
        options?: {
            tone?: Toast['tone'];
            actionLabel?: string;
            durationMs?: number;
            onAction?: () => void;
        },
    ): void {
        const toastId = Math.random().toString(36).substring(2, 9);
        this.toasts.update(toasts => [...toasts, {
            id: toastId,
            title,
            message,
            tone: options?.tone,
            actionLabel: options?.actionLabel,
            onAction: options?.onAction,
        }]);

        const duration = options?.durationMs ?? (options?.actionLabel ? 15000 : 5000);
        setTimeout(() => {
            this.removeToast(toastId);
        }, duration);
    }

    runToastAction(toast: Toast): void {
        toast.onAction?.();
        this.removeToast(toast.id);
    }

    private _runExportAction(
        action: 'download' | 'rerun',
        exportId: string,
        fileName?: string | null,
        format?: AppUserProcessExportFormat,
    ): void {
        if (action === 'download') {
            this._exportTracker.download(exportId, fileName, format);
            return;
        }
        void this._exportTracker.rerun(exportId);
    }

    /**
     * Remove a toast by id
     */
    removeToast(id: string): void {
        this.toasts.update(toasts => toasts.filter(t => t.id !== id));
    }
}
