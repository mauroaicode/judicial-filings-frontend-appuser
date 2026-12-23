import { normalizeProcessCourtDirectory } from './court-directory.model';

describe('normalizeProcessCourtDirectory', () => {
  it('normalizes desk_code and sorts active entries first', () => {
    const result = normalizeProcessCourtDirectory({
      desk_code: '76-001-43-03-001',
      entries: [
        {
          id: 'inactive-1',
          email: 'a-old@cendoj.ramajudicial.gov.co',
          name: 'Juzgado 01 Civil Municipal Ejecución Sentencias',
          corporation: 'Juzgado Municipal De Ejecución',
          specialty: 'Civil',
          department: 'Valle del Cauca',
          city: 'Cali',
          account_type: 'Despacho',
          desk_code: '760014303001',
          is_active: false,
        },
        {
          id: 'active-1',
          email: 'j01ejecmcali@cendoj.ramajudicial.gov.co',
          name: 'Juzgado 01 Civil Municipal Ejecución Sentencias - Valle del Cauca - Cali',
          corporation: 'Juzgado Municipal De Ejecución',
          specialty: 'Civil',
          department: 'Valle del Cauca',
          city: 'Cali',
          account_type: 'Despacho',
          desk_code: '760014303001',
          is_active: true,
        },
      ],
    });

    expect(result.desk_code).toBe('760014303001');
    expect(result.entries.length).toBe(2);
    expect(result.entries[0].email).toBe('j01ejecmcali@cendoj.ramajudicial.gov.co');
    expect(result.entries[0].is_active).toBeTrue();
    expect(result.entries[1].is_active).toBeFalse();
  });

  it('handles null or malformed payloads safely', () => {
    expect(normalizeProcessCourtDirectory(null)).toEqual({ desk_code: null, entries: [] });
    expect(normalizeProcessCourtDirectory({ desk_code: null, entries: [] })).toEqual({
      desk_code: null,
      entries: [],
    });
  });
});
