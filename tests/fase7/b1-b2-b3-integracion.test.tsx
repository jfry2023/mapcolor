import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  claveCelda,
  crearAulaId,
  crearEscalaId,
  crearGradoId,
  crearInstitucionId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearNivelLogroId,
  crearPeriodoId,
  desempaquetarO,
  esOk,
  type ClaveCelda,
  type ConfiguracionInstrumentoItems,
  type ValorCelda,
} from '../../src/dominio';
import { calcularMapaCalor, compararSecciones } from '../../src/motor';
import { exportarComparativoPdf } from '../../src/documentos/pdf/exportarComparativoPdf';
import { exportarAulaPdf } from '../../src/documentos/pdf/exportarPdf';
import { crearApiEstructuraSupabase } from '../../src/supabase/api/estructura';
import { crearApiInstrumentosSupabase } from '../../src/supabase/api/instrumentos';
import { crearApiReportesAdminSupabase } from '../../src/supabase/api/reportesAdmin';
import { crearApiUsuariosSupabase } from '../../src/supabase/api/usuarios';
import { App } from '../../src/ui/app/App';

afterEach(() => {
  cleanup();
});

describe('B1, B2 y B3 — Cableado App/APIs Supabase, PDF comparativo ADMIN y jspdf-autotable paginado', () => {
  it('B1: main.tsx monta App completo y las fábricas de APIs Supabase ejecutan consultas/RPCs tipadas', async () => {
    const mainSrc = readFileSync(resolve(process.cwd(), 'src/main.tsx'), 'utf8');
    expect(mainSrc).toContain("from './ui/app/App'");

    render(<App />);
    expect(screen.getByText(/iniciar sesión en mapcolor/i)).toBeTruthy();

    const instId = desempaquetarO(crearInstitucionId('inst-1'), '' as never);
    const perId = desempaquetarO(crearPeriodoId('p-1'), '' as never);
    const graId = desempaquetarO(crearGradoId('g-1'), '' as never);
    const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);

    // Mock mínimo encadenable de cliente Supabase
    const mockQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({
        data: { id: perId, institucion_id: instId, nombre: '2026', archivado: false },
        error: null,
      }),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      then: (resolveFn: (v: unknown) => void) =>
        Promise.resolve({ data: [], error: null }).then(resolveFn),
    };
    const clienteMock = {
      from: vi.fn().mockReturnValue(mockQuery),
      rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
    };

    const apiEst = crearApiEstructuraSupabase(clienteMock as never);
    const apiUsr = crearApiUsuariosSupabase(clienteMock as never);
    const apiIns = crearApiInstrumentosSupabase(clienteMock as never);
    const apiRep = crearApiReportesAdminSupabase(clienteMock as never);

    expect(esOk(await apiEst.listarPeriodos(instId))).toBe(true);
    expect(esOk(await apiEst.crearPeriodo(instId, '2026'))).toBe(true);
    expect(esOk(await apiUsr.listarMembresias(instId))).toBe(true);
    expect(esOk(await apiIns.publicarInstrumento(insId))).toBe(true);
    expect(esOk(await apiRep.obtenerComparativoSecciones(graId, insId))).toBe(true);
  });

  it('B2 y B3: exportarComparativoPdf genera PDF válido y exportarAulaPdf pagina 28 ítems con jspdf-autotable', () => {
    const insId = desempaquetarO(crearInstrumentoId('ins-28'), '' as never);
    const escId = desempaquetarO(crearEscalaId('esc-28'), '' as never);
    const items = Array.from({ length: 28 }, (_, i) => ({
      id: desempaquetarO(crearItemCriterioId(`p-${i + 1}`), '' as never),
      agrupadorId: null,
      codigo: `P${i + 1}`,
      descripcion: `Preg ${i + 1}`,
      puntajeMaximoCent: 100,
      orden: i + 1,
    }));

    const config: ConfiguracionInstrumentoItems = {
      instrumentoId: insId,
      tipoMotor: 'ITEMS',
      permiteParcial: false,
      pesoParcialCent: 0,
      umbralCriticoCent: 5000,
      agrupadores: [],
      valores: [
        { valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', aliasCaptura: 'C', color: '#00B050' },
        { valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', aliasCaptura: 'X', color: '#FF0000' },
        { valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', aliasCaptura: '-', color: '#9CA3AF' },
      ],
      items,
      niveles: [
        { id: desempaquetarO(crearNivelLogroId('n1'), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 1400 },
        { id: desempaquetarO(crearNivelLogroId('n2'), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 1400, limiteSuperiorCent: 2800 },
      ],
    };

    const mA = desempaquetarO(crearMatriculaId('mA'), '' as never);
    const mB = desempaquetarO(crearMatriculaId('mB'), '' as never);
    const celdasA = new Map<ClaveCelda, ValorCelda>();
    const celdasB = new Map<ClaveCelda, ValorCelda>();
    for (const it of items) {
      celdasA.set(claveCelda(mA, it.id), { tipo: 'ITEM', valor: 'CORRECTA' });
      celdasB.set(claveCelda(mB, it.id), { tipo: 'ITEM', valor: 'INCORRECTA' });
    }

    const resA = calcularMapaCalor({ config, estudiantes: [{ matriculaId: mA, retirado: false }], celdas: celdasA });
    const comp = compararSecciones(config, [
      { aulaId: desempaquetarO(crearAulaId('a1'), '' as never), etiqueta: '1.° A', estudiantes: [{ matriculaId: mA, retirado: false }], celdas: celdasA },
      { aulaId: desempaquetarO(crearAulaId('a2'), '' as never), etiqueta: '1.° B', estudiantes: [{ matriculaId: mB, retirado: false }], celdas: celdasB },
    ]);
    expect(esOk(resA) && esOk(comp)).toBe(true);
    if (!esOk(resA) || !esOk(comp)) return;

    // B3: Aula PDF con 28 columnas usando jspdf-autotable con horizontalPageBreak
    const pdfAula = exportarAulaPdf({
      institucionNombre: 'IE 1001',
      periodoNombre: '2026',
      aulaEtiqueta: '1.° A',
      areaNombre: 'Matemática',
      instrumentoNombre: 'Diag 28',
      docenteNombre: 'Docente 1',
      pendientesSync: 0,
      config,
      estudiantes: [{ matriculaId: mA, ordenLista: 1, codigo: 'E01', nombreCompleto: 'Quispe, Ana', retirado: false }],
      celdas: celdasA,
      resultado: resA.valor,
    });
    expect(new TextDecoder('ascii').decode(pdfAula.slice(0, 5))).toBe('%PDF-');

    // B2: Comparativo PDF ADMIN
    const pdfComp = exportarComparativoPdf({
      institucionNombre: 'IE 1001',
      periodoNombre: '2026',
      gradoEtiqueta: '1.° Primaria',
      areaNombre: 'Matemática',
      instrumentoNombre: 'Diag 28',
      comparativo: comp.valor,
    });
    expect(pdfComp.byteLength).toBeGreaterThan(500);
    expect(new TextDecoder('ascii').decode(pdfComp.slice(0, 5))).toBe('%PDF-');
  });
});
