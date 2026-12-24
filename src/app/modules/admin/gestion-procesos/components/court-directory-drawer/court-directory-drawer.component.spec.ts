import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Translation, TranslocoLoader, provideTransloco } from '@jsverse/transloco';
import { Observable, of } from 'rxjs';
import { CourtDirectoryEntry } from '@app/core/models/court-directory/court-directory.model';
import { parseFilingNumber } from '@app/core/utils/filing-number.util';
import { CourtDirectoryDrawerComponent } from './court-directory-drawer.component';

class DrawerTestLoader implements TranslocoLoader {
  getTranslation(): Observable<Translation> {
    return of({
      processDetail: { court: 'Despacho' },
      courtDirectory: {
        seeMore: 'Ver más',
        close: 'Cerrar',
        emailSection: 'Correo electrónico',
        copyEmail: 'Copiar correo',
        copyCode: 'Copiar código',
        deskCode: 'Código del despacho',
        currentDeskCode: 'Código del despacho actual',
        deskExplainer: 'Esos primeros 12 dígitos identifican al juzgado. Son el código del despacho.',
        deskExplainerOverridden:
          'Este proceso cambió de despacho. El código superior corresponde al despacho actual; los primeros 12 dígitos del radicado corresponden al despacho de origen.',
        notInDirectory: 'No registrado en directorio',
        noDeskCode: 'Sin código de despacho',
        error: 'Error cargando directorio',
        inactiveEmail: 'Correo inactivo',
        directoryName: 'Nombre',
        city: 'Ciudad',
        department: 'Departamento',
        specialty: 'Especialidad',
        corporation: 'Corporación',
        accountType: 'Tipo de cuenta',
        segments: {
          desk: 'Despacho',
          originDesk: 'Despacho de origen',
          year: 'Año',
          consecutive: 'Consecutivo',
          instance: 'Instancia',
        },
      },
    });
  }
}

describe('CourtDirectoryDrawerComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourtDirectoryDrawerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideTransloco({
          config: {
            availableLangs: ['es'],
            defaultLang: 'es',
            fallbackLang: 'es',
            reRenderOnLangChange: true,
            prodMode: true,
          },
          loader: DrawerTestLoader,
        }),
      ],
    }).compileComponents();
  });

  it('displays and copies resolvedDeskCode instead of the origin filing prefix when overridden', () => {
    const fixture = TestBed.createComponent(CourtDirectoryDrawerComponent);
    const filing = parseFilingNumber('76001400300120240012300');
    const entry: CourtDirectoryEntry = {
      id: 'exec-1',
      email: 'j01ejecmcali@cendoj.ramajudicial.gov.co',
      name: 'Juzgado 01 Civil Municipal Ejecución Sentencias - Valle del Cauca - Cali',
      corporation: 'Juzgado Municipal De Ejecución',
      specialty: 'Civil',
      department: 'Valle del Cauca',
      city: 'Cali',
      account_type: 'Despacho',
      desk_code: '760014303001',
      is_active: true,
    };

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('courtName', entry.name);
    fixture.componentRef.setInput('filing', filing);
    fixture.componentRef.setInput('resolvedDeskCode', '760014303001');
    fixture.componentRef.setInput('entries', [entry]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.isDeskCodeOverridden()).toBeTrue();
    expect(element.querySelector('.drawer-code-line .drawer-kicker')?.textContent?.trim()).toBe(
      'Código del despacho actual',
    );
    expect(element.querySelector('.drawer-code')?.textContent?.trim()).toBe('760014303001');
    expect(element.querySelector('.drawer-code-block .drawer-hint')?.textContent?.trim()).toBe(
      'Este proceso cambió de despacho. El código superior corresponde al despacho actual; los primeros 12 dígitos del radicado corresponden al despacho de origen.',
    );
    expect(element.querySelector('.drawer-segments span')?.textContent?.trim()).toContain(
      'Despacho de origen',
    );
    expect(element.querySelector('.drawer-email')?.textContent?.trim()).toBe(
      'j01ejecmcali@cendoj.ramajudicial.gov.co',
    );

    const copiedCodes: string[] = [];
    fixture.componentInstance.copyCode.subscribe((code) => copiedCodes.push(code));
    const copyCodeBtn = element.querySelector(
      '.drawer-code-line button',
    ) as HTMLButtonElement | null;
    copyCodeBtn?.click();

    expect(copiedCodes).toEqual(['760014303001']);
  });

  it('keeps default labels and falls back to filing.deskCode when not overridden', () => {
    const fixture = TestBed.createComponent(CourtDirectoryDrawerComponent);
    const filing = parseFilingNumber('76001400300120240012300');

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('filing', filing);
    fixture.componentRef.setInput('resolvedDeskCode', null);
    fixture.componentRef.setInput('entries', []);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.isDeskCodeOverridden()).toBeFalse();
    expect(element.querySelector('.drawer-code-line .drawer-kicker')?.textContent?.trim()).toBe(
      'Código del despacho',
    );
    expect(element.querySelector('.drawer-code')?.textContent?.trim()).toBe('760014003001');
    expect(element.querySelector('.drawer-code-block .drawer-hint')?.textContent?.trim()).toBe(
      'Esos primeros 12 dígitos identifican al juzgado. Son el código del despacho.',
    );
    expect(element.querySelector('.drawer-segments span')?.textContent?.trim()).toContain(
      'Despacho',
    );
    expect(element.querySelector('.drawer-segments span')?.textContent?.trim()).not.toContain(
      'Despacho de origen',
    );

    // Also false when resolvedDeskCode matches filing.deskCode
    fixture.componentRef.setInput('resolvedDeskCode', '760014003001');
    fixture.detectChanges();
    expect(fixture.componentInstance.isDeskCodeOverridden()).toBeFalse();
    expect(element.querySelector('.drawer-code-line .drawer-kicker')?.textContent?.trim()).toBe(
      'Código del despacho',
    );
  });
});
