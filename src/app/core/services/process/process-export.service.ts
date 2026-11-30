import { HttpClient, HttpHeaders, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '@app/core/config/environment.config';
import {
  AppUserProcessExportListResponse,
  AppUserProcessExportPayload,
  AppUserProcessExportResponse,
} from '@app/core/models/process/process-export.model';
import {
  filenameFromContentDisposition,
  readExportDownloadError,
  saveAuthenticatedDownload,
} from '@app/core/utils/process-export.util';

export class ProcessExportDownloadError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ProcessExportDownloadError';
    this.status = status;
  }
}

@Injectable({
  providedIn: 'root',
})
export class ProcessExportService {
  private readonly _http = inject(HttpClient);

  enqueue(payload: AppUserProcessExportPayload) {
    const url = `${environment.apiBaseUrl}/processes/export`;
    return this._http.post<AppUserProcessExportResponse>(url, payload);
  }

  list(page = 1, perPage = 10) {
    const url = `${environment.apiBaseUrl}/processes/exports`;
    return this._http.get<AppUserProcessExportListResponse>(url, {
      params: {
        page: page.toString(),
        per_page: perPage.toString(),
      },
    });
  }

  get(exportId: string) {
    const url = `${environment.apiBaseUrl}/processes/exports/${exportId}`;
    return this._http.get<AppUserProcessExportResponse>(url);
  }

  rerun(exportId: string) {
    const url = `${environment.apiBaseUrl}/processes/exports/${exportId}/rerun`;
    return this._http.post<AppUserProcessExportResponse>(url, {});
  }

  /**
   * El archivo se pide con el cliente autenticado. No sirve un enlace directo:
   * el endpoint exige `Authorization: Bearer`.
   */
  download(exportId: string) {
    const url = `${environment.apiBaseUrl}/processes/exports/${exportId}/download`;
    return this._http.get(url, {
      headers: new HttpHeaders({
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      responseType: 'blob',
      observe: 'response',
    });
  }

  async downloadFile(exportId: string, fileName?: string | null): Promise<void> {
    let response: HttpResponse<Blob>;
    try {
      response = await firstValueFrom(this.download(exportId));
    } catch (error) {
      const parsed = await readExportDownloadError(error);
      throw new ProcessExportDownloadError(parsed.status, parsed.message);
    }

    const blob = response.body;
    if (!blob || blob.size === 0 || blob.type.includes('application/json')) {
      const message = blob ? await readBlobMessage(blob) : '';
      throw new ProcessExportDownloadError(0, message);
    }

    const headerName = filenameFromContentDisposition(response.headers.get('Content-Disposition'));
    const resolvedName = fileName?.trim() || headerName || 'procesos.xlsx';
    saveAuthenticatedDownload(blob, resolvedName);
  }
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
