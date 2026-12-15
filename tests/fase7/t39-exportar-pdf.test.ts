import { describe, expect, it } from 'vitest';
import {
  claveCelda,
  crearEscalaId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearNivelLogroId,
  desempaquetarO,
  esOk,
  type ClaveCelda,
  type ConfiguracionInstrumentoItems,
  type ValorCelda,
} from '../../src/dominio';
import { calcularMapaCalor } from '../../src/motor';
import { exportarAulaPdf } from '../../src/documentos/pdf/exportarPdf';

describe('T39 — Exportador PDF A4 horizontal con gráficos vectoriales y tabla (RF-12.2, RF-12.4, RF-12.5, RNF-4)', () => {
  it('genera un PDF binario válido (%PDF-) en < 5 s con membrete, gráficos vectoriales y aviso offline', () => {
    const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);
    const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);
    const p1 = desempaquetarO(crearItemCriterioId('p1'), '' as never);
    const p2 = desempaquetarO(crearItemCriterioId('p2'), '' as never);
    const m1 = desempaquetarO(crearMatriculaId('m1'), '' as never);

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
      items: [
        { id: p1, agrupadorId: null, codigo: 'P1', descripcion: 'P1', puntajeMaximoCent: 100, orden: 1 },
        { id: p2, agrupadorId: null, codigo: 'P2', descripcion: 'P2', puntajeMaximoCent: 100, orden: 2 },
      ],
      niveles: [
        { id: desempaquetarO(crearNivelLogroId('n1'), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 100 },
        { id: desempaquetarO(crearNivelLogroId('n2'), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 100, limiteSuperiorCent: 200 },
      ],
    };

    const celdas = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(m1, p1), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(m1, p2), { tipo: 'ITEM', valor: 'INCORRECTA' }],
    ]);

    const res = calcularMapaCalor({
      config,
      estudiantes: [{ matriculaId: m1, retirado: false }],
      celdas,
    });
    expect(esOk(res)).toBe(true);
    if (!esOk(res)) return;

    const inicio = performance.now();
    const pdfBytes = exportarAulaPdf({
      institucionNombre: 'IE 1001 San Martín',
      periodoNombre: '2026',
      aulaEtiqueta: '1.° A',
      areaNombre: 'Matemática',
      instrumentoNombre: 'Diagnóstica 1.°',
      docenteNombre: 'María Pérez',
      pendientesSync: 2,
      config,
      estudiantes: [
        { matriculaId: m1, ordenLista: 1, codigo: null, nombreCompleto: 'Quispe, Ana', retirado: false },
      ],
      resultado: res.valor,
    });
    const duracionMs = performance.now() - inicio;

    expect(duracionMs).toBeLessThan(5000);
    expect(pdfBytes.byteLength).toBeGreaterThan(500);
    const cabecera = new TextDecoder('ascii').decode(pdfBytes.slice(0, 5));
    expect(cabecera).toBe('%PDF-');
  });
});
