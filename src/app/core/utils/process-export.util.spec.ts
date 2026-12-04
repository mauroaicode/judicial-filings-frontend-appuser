import {
  buildProcessExportPayload,
  describeProcessExportFilters,
  filenameFromContentDisposition,
  parseProcessExportFinishedEvent,
  resolveExportFormat,
  resolveExportMessage,
} from './process-export.util';

describe('process export payload', () => {
  const options = {
    format: 'xlsx' as const,
    include_plaintiffs: true,
    include_defendants: false,
    include_other_subjects: true,
  };

  it('omite vacíos y no envía la hoja de actuaciones', () => {
    const payload = buildProcessExportPayload(
      {
        process_number: '  ',
        court: '006',
        status: 'active',
        severity_color: 'red',
        lawyer_role: 'none',
        removed_from_judicial_branch: false,
        has_multiple_instances: undefined,
        plaintiff: null,
      },
      options,
    );

    expect(payload).toEqual({
      format: 'xlsx',
      include_plaintiffs: true,
      include_defendants: false,
      include_other_subjects: true,
      court: '006',
      status: 'active',
      severity_color: 'red',
      lawyer_role: 'none',
      removed_from_judicial_branch: false,
    });
    expect('include_actions' in payload).toBeFalse();
    expect('actions_from' in payload).toBeFalse();
    expect('actions_to' in payload).toBeFalse();
    expect('process_number' in payload).toBeFalse();
  });

  it('envía format pdf junto con los filtros activos y sujetos', () => {
    const payload = buildProcessExportPayload(
      { privacy: 'private', alta_manual: true },
      { ...options, format: 'pdf' },
    );

    expect(payload.format).toBe('pdf');
    expect(payload.privacy).toBe('private');
    expect(payload.alta_manual).toBeTrue();
    expect(payload.include_plaintiffs).toBeTrue();
    expect('include_actions' in payload).toBeFalse();
    expect('actions_from' in payload).toBeFalse();
    expect('actions_to' in payload).toBeFalse();
  });

  it('conserva extensiones .pdf y .xlsx en Content-Disposition y resuelve formato', () => {
    expect(
      filenameFromContentDisposition(
        'attachment; filename="procesos-mi-org-20261203-190000.pdf"',
        'pdf',
      ),
    ).toBe('procesos-mi-org-20261203-190000.pdf');

    expect(
      filenameFromContentDisposition(
        'attachment; filename="procesos-mi-org-20261203-190000.xlsx"',
        'xlsx',
      ),
    ).toBe('procesos-mi-org-20261203-190000.xlsx');

    expect(filenameFromContentDisposition('attachment; filename="reporte"', 'pdf')).toBe('reporte.pdf');
    expect(resolveExportFormat(undefined, 'procesos.pdf')).toBe('pdf');
    expect(resolveExportFormat(undefined, null, 'application/pdf')).toBe('pdf');
    expect(resolveExportFormat(undefined, 'procesos.xlsx')).toBe('xlsx');

    expect(resolveExportMessage('process.export_queued', 'En cola')).toBe('En cola');
    expect(resolveExportMessage('Supera el límite de 800 procesos.', 'Error')).toBe(
      'Supera el límite de 800 procesos.',
    );
  });

  it('resume los filtros activos y reconoce la notificación de fin', () => {
    const chips = describeProcessExportFilters({
      severity_color: 'red',
      status: 'active',
      lawyer_role: 'plaintiff',
      process_number: '76001',
    });

    expect(chips.map((chip) => chip.id)).toEqual(['process_number', 'status', 'lawyer_role', 'severity_color']);

    expect(
      parseProcessExportFinishedEvent({
        type: 'AppUserProcessExportFinished',
        data: {
          type: 'app-user-process-export-finished',
          export_id: 'abc',
          status: 'completed',
          format: 'pdf',
          row_count: 4,
          action_row_count: 0,
          downloadable: true,
          file_name: 'procesos.pdf',
        },
      }),
    ).toEqual({
      export_id: 'abc',
      status: 'completed',
      format: 'pdf',
      row_count: 4,
      action_row_count: 0,
      downloadable: true,
      download_url: null,
      file_name: 'procesos.pdf',
      error_message: null,
    });
  });
});
