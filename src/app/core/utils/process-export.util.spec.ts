import {
  buildProcessExportPayload,
  describeProcessExportFilters,
  isActionsDateRangeValid,
  parseProcessExportFinishedEvent,
} from './process-export.util';

describe('process export payload', () => {
  const options = {
    include_plaintiffs: true,
    include_defendants: false,
    include_other_subjects: true,
    include_actions: false,
    actions_from: '',
    actions_to: '2026-02-01',
  };

  it('omite vacíos y no envía fechas de actuaciones si la hoja está apagada', () => {
    const payload = buildProcessExportPayload(
      {
        process_number: '  ',
        court: '006',
        status: 'active',
        severity_color: 'red',
        lawyer_role: 'none',
        removed_from_judicial_branch: false,
        has_multiple_instances: undefined,
        plaintiff: null as unknown as string,
      },
      options,
    );

    expect(payload).toEqual({
      include_plaintiffs: true,
      include_defendants: false,
      include_other_subjects: true,
      include_actions: false,
      court: '006',
      status: 'active',
      severity_color: 'red',
      lawyer_role: 'none',
      removed_from_judicial_branch: false,
    });
    expect(payload.actions_from).toBeUndefined();
    expect(payload.actions_to).toBeUndefined();
    expect('process_number' in payload).toBeFalse();
  });

  it('incluye el rango de actuaciones solo cuando la hoja está activa', () => {
    const payload = buildProcessExportPayload(
      { privacy: 'private', alta_manual: true },
      {
        ...options,
        include_actions: true,
        actions_from: '2026-01-01',
        actions_to: '2026-02-01',
      },
    );

    expect(payload.include_actions).toBeTrue();
    expect(payload.actions_from).toBe('2026-01-01');
    expect(payload.actions_to).toBe('2026-02-01');
    expect(payload.privacy).toBe('private');
    expect(payload.alta_manual).toBeTrue();
  });

  it('valida que la fecha inicial no sea posterior a la final', () => {
    expect(isActionsDateRangeValid('', '2026-02-01')).toBeTrue();
    expect(isActionsDateRangeValid('2026-01-01', '2026-02-01')).toBeTrue();
    expect(isActionsDateRangeValid('2026-03-01', '2026-02-01')).toBeFalse();
  });

  it('resume los filtros activos y reconoce la notificación de fin', () => {
    const chips = describeProcessExportFilters({
      severity_color: 'red',
      status: 'active',
      lawyer_role: 'plaintiff',
      process_number: '76001',
      include_actions: true,
    });

    expect(chips.map((chip) => chip.id)).toEqual(['process_number', 'status', 'lawyer_role', 'severity_color']);

    expect(
      parseProcessExportFinishedEvent({
        type: 'AppUserProcessExportFinished',
        data: {
          type: 'app-user-process-export-finished',
          export_id: 'abc',
          status: 'completed',
          row_count: 4,
          action_row_count: 0,
          downloadable: true,
          file_name: 'procesos.xlsx',
        },
      }),
    ).toEqual({
      export_id: 'abc',
      status: 'completed',
      row_count: 4,
      action_row_count: 0,
      downloadable: true,
      download_url: null,
      file_name: 'procesos.xlsx',
      error_message: null,
    });
  });
});
