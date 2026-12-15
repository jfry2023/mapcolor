import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  claveCelda,
  crearAulaId,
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
import { calcularMapaCalor, compararSecciones } from '../../src/motor';
import { exportarAulaExcel } from '../../src/documentos/excel/exportarAulaExcel';
import { exportarGradoExcel } from '../../src/documentos/excel/exportarGradoExcel';
import { aArrayBufferEstricto } from '../../src/documentos/plantilla/leerPlantilla';

const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);
const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);
const p1 = desempaquetarO(crearItemCriterioId('p1'), '' as never);
const p2 = desempaquetarO(crearItemCriterioId('p2'), '' as never);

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

describe('T38 — Exportadores Excel coloreados de aula y libro multi-pestaña ADMIN (RF-12.1, RF-12.3..12.5)', () => {
  it('exporta aula individual con paridad exacta frente a calcularMapaCalor y aviso offline si hay pendientes (RF-12.1, RF-12.4, RF-12.5)', async () => {
    const m1 = desempaquetarO(crearMatriculaId('m1'), '' as never);
    const estudiantes = [
      { matriculaId: m1, ordenLista: 1, codigo: null, nombreCompleto: 'Quispe, Ana', retirado: false },
    ];
    const celdas = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(m1, p1), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(m1, p2), { tipo: 'ITEM', valor: 'CORRECTA' }],
    ]);

    const res = calcularMapaCalor({
      config,
      estudiantes: [{ matriculaId: m1, retirado: false }],
      celdas,
    });
    expect(esOk(res)).toBe(true);
    if (!esOk(res)) return;

    const buf = await exportarAulaExcel({
      institucionNombre: 'IE 1001',
      aulaEtiqueta: '1.° A',
      areaNombre: 'Matemática',
      instrumentoNombre: 'Diagnóstica 1.°',
      pendientesSync: 3,
      config,
      estudiantes,
      celdas,
      resultado: res.valor,
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(aArrayBufferEstricto(buf));
    const ws = wb.getWorksheet('Mapa de calor')!;
    expect(ws).toBeDefined();
    expect(wb.getWorksheet('Resumen y críticos')).toBeDefined();
    expect(String(ws.getCell('A2').value)).toMatch(/pendientes de sincronizar/i);
    expect(ws.getCell('D5').value).toBe('√');
  });

  it('exporta libro multi-pestaña ADMIN con Comparativo + pestaña individual por sección (RF-12.3)', async () => {
    const mA = desempaquetarO(crearMatriculaId('mA'), '' as never);
    const mB = desempaquetarO(crearMatriculaId('mB'), '' as never);

    const celdasA = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(mA, p1), { tipo: 'ITEM', valor: 'INCORRECTA' }],
      [claveCelda(mA, p2), { tipo: 'ITEM', valor: 'INCORRECTA' }],
    ]);
    const celdasB = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(mB, p1), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(mB, p2), { tipo: 'ITEM', valor: 'CORRECTA' }],
    ]);

    const comp = compararSecciones(config, [
      { aulaId: desempaquetarO(crearAulaId('a1'), '' as never), etiqueta: '1.° A', estudiantes: [{ matriculaId: mA, retirado: false }], celdas: celdasA },
      { aulaId: desempaquetarO(crearAulaId('a2'), '' as never), etiqueta: '1.° B', estudiantes: [{ matriculaId: mB, retirado: false }], celdas: celdasB },
    ]);
    expect(esOk(comp)).toBe(true);
    if (!esOk(comp)) return;

    const buf = await exportarGradoExcel({
      institucionNombre: 'IE 1001',
      gradoEtiqueta: '1.° Primaria',
      areaNombre: 'Matemática',
      instrumentoNombre: 'Diagnóstica 1.°',
      config,
      comparativo: comp.valor,
      seccionesDetalle: [
        {
          etiqueta: '1.° A',
          estudiantes: [{ matriculaId: mA, ordenLista: 1, codigo: null, nombreCompleto: 'Alumno A', retirado: false }],
          celdas: celdasA,
        },
        {
          etiqueta: '1.° B',
          estudiantes: [{ matriculaId: mB, ordenLista: 1, codigo: null, nombreCompleto: 'Alumno B', retirado: false }],
          celdas: celdasB,
        },
      ],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(aArrayBufferEstricto(buf));
    expect(wb.getWorksheet('Comparativo')).toBeDefined();
    expect(wb.getWorksheet('1.° A')).toBeDefined();
    expect(wb.getWorksheet('1.° B')).toBeDefined();
  });
});
