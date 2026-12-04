import { inject, Injectable, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Subscription, of, timer } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { Subject } from 'rxjs';
import {
  AppUserProcessExportFinishedEvent,
  AppUserProcessExportFormat,
  ProcessExportToast,
} from '@app/core/models/process/process-export.model';
import { NotificationService } from '@app/core/services/notification/notification.service';
import { ProcessExportDownloadError, ProcessExportService } from '@app/core/services/process/process-export.service';
import { resolveExportMessage, toProcessExportFinishedEvent } from '@app/core/utils/process-export.util';

const POLL_INTERVAL_MS = 4000;
const MAX_POLLS = 150;

@Injectable({
  providedIn: 'root',
})
export class ProcessExportTrackerService {
  private readonly _api = inject(ProcessExportService);
  private readonly _notifications = inject(NotificationService);
  private readonly _transloco = inject(TranslocoService);

  private readonly _terminal$ = new Subject<AppUserProcessExportFinishedEvent>();
  readonly terminal$ = this._terminal$.asObservable();

  private readonly _changed$ = new Subject<void>();
  readonly changed$ = this._changed$.asObservable();

  private readonly _toasts$ = new Subject<ProcessExportToast>();
  readonly toasts$ = this._toasts$.asObservable();

  private readonly _tracking = signal(0);
  readonly tracking = this._tracking.asReadonly();

  private readonly _polls = new Map<string, Subscription>();
  private readonly _finished = new Set<string>();

  constructor() {
    this._notifications.processExportFinished$.subscribe((event) => {
      if (event.status === 'completed' || event.status === 'failed') {
        this.finish(event);
      }
    });
  }

  track(exportId: string): void {
    if (!exportId || this._polls.has(exportId)) return;

    this._tracking.update((count) => count + 1);
    let attempts = 0;
    const subscription = timer(POLL_INTERVAL_MS, POLL_INTERVAL_MS)
      .pipe(switchMap(() => this._api.get(exportId).pipe(catchError(() => of(null)))))
      .subscribe((response) => {
        if (!this._polls.has(exportId)) return;
        attempts += 1;
        const current = response?.export;
        if (current?.status === 'completed' || current?.status === 'failed') {
          this.finish(toProcessExportFinishedEvent(current));
          return;
        }
        if (attempts >= MAX_POLLS) {
          this._stop(exportId);
        }
      });

    this._polls.set(exportId, subscription);
  }

  finish(event: AppUserProcessExportFinishedEvent): void {
    this._stop(event.export_id);
    const key = `${event.export_id}:${event.status}`;
    if (this._finished.has(key)) return;
    this._finished.add(key);
    this._terminal$.next(event);
    this._changed$.next();
  }

  markChanged(): void {
    this._changed$.next();
  }

  pushToast(toast: ProcessExportToast): void {
    this._toasts$.next(toast);
  }

  claimToast(exportId: string, status: string): boolean {
    const key = `toast:${exportId}:${status}`;
    if (this._finished.has(key)) return false;
    this._finished.add(key);
    return true;
  }

  download(exportId: string, fileName?: string | null, format?: AppUserProcessExportFormat): void {
    void this._api.downloadFile(exportId, fileName, format).catch((error: unknown) => {
      this.notifyDownloadFailure(error, exportId);
    });
  }

  notifyDownloadFailure(error: unknown, exportId: string): void {
    const status = error instanceof ProcessExportDownloadError ? error.status : 0;
    const apiMessage = error instanceof ProcessExportDownloadError ? error.message.trim() : '';

    if (status === 409) {
      this.pushToast({
        tone: 'info',
        title: this._transloco.translate('gestionProcesos.export.notReadyTitle'),
        message: resolveExportMessage(apiMessage, this._transloco.translate('gestionProcesos.export.notReady')),
        actionLabel: this._transloco.translate('gestionProcesos.export.rerunShort'),
        action: 'rerun',
        exportId,
        durationMs: 15000,
      });
      return;
    }

    if (status === 410) {
      this.pushToast({
        tone: 'error',
        title: this._transloco.translate('gestionProcesos.export.expiredTitle'),
        message: resolveExportMessage(apiMessage, this._transloco.translate('gestionProcesos.export.expired')),
        actionLabel: this._transloco.translate('gestionProcesos.export.rerunShort'),
        action: 'rerun',
        exportId,
        durationMs: 15000,
      });
      return;
    }

    this.pushToast({
      tone: 'error',
      title: this._transloco.translate('gestionProcesos.export.downloadErrorTitle'),
      message: resolveExportMessage(apiMessage, this._transloco.translate('gestionProcesos.export.downloadError')),
      durationMs: 8000,
    });
  }

  rerun(exportId: string): Promise<void> {
    return new Promise((resolve) => {
      this._api.rerun(exportId).subscribe({
        next: (response) => {
          this.track(response.export.id);
          this.markChanged();
          this.pushToast({
            tone: 'info',
            title: this._transloco.translate('gestionProcesos.export.queuedTitle'),
            message: resolveExportMessage(
              response.message,
              this._transloco.translate('gestionProcesos.export.queued'),
            ),
            durationMs: 6000,
          });
          resolve();
        },
        error: (error: { error?: { message?: string } }) => {
          const fallback = this._transloco.translate('gestionProcesos.export.rerunError');
          this.pushToast({
            tone: 'error',
            title: fallback,
            message: resolveExportMessage(error.error?.message, fallback),
            durationMs: 8000,
          });
          resolve();
        },
      });
    });
  }

  private _stop(exportId: string): void {
    const subscription = this._polls.get(exportId);
    if (!subscription) return;
    subscription.unsubscribe();
    this._polls.delete(exportId);
    this._tracking.update((count) => Math.max(0, count - 1));
  }
}
