import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  claveCelda,
  crearAgrupadorId,
  crearAulaId,
  crearEscalaId,
  crearEvaluacionAulaId,
  crearInstitucionId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearNivelLogroId,
  crearUsuarioId,
  desempaquetarO,
  type ClaveCelda,
  type ConfiguracionInstrumentoItems,
  type ValorCelda,
} from '../../src/dominio';
import { generarPlantillaExcel } from '../../src/documentos/plantilla/generarPlantilla';
import { aArrayBufferEstricto } from '../../src/documentos/plantilla/leerPlantilla';

describe('T36 — Firma SHA-256 y generador de plantilla Excel oficial (RF-9.1..9.4, CL-8, CL-35)', () => {
  it('genera un .xlsx con hojas Respuestas, _listas (veryHidden sin Parcial si permite_parcial=false) y _mapcolor_meta firmada SHA-256', async () => {
    const instId = desempaquetarO(crearInstitucionId('inst-1'), '' as never);
    const aulaId = desempaquetarO(crearAulaId('aula-1a'), '' as never);
    const evId = desempaquetarO(crearEvaluacionAulaId('ev-1'), '' as never);
    const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);
    const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);
    const agr1 = desempaquetarO(crearAgrupadorId('agr-1'), '' as never);
    const p1 = desempaquetarO(crearItemCriterioId('p1'), '' as never);
    const p2 = desempaquetarO(crearItemCriterioId('p2'), '' as never);
    const m1 = desempaquetarO(crearMatriculaId('m1'), '' as never);
    const m2 = desempaquetarO(crearMatriculaId('m2'), '' as never);
    const mRet = desempaquetarO(crearMatriculaId('mRet'), '' as never);

    const config: ConfiguracionInstrumentoItems = {
      instrumentoId: insId,
      tipoMotor: 'ITEMS',
      permiteParcial: false,
      pesoParcialCent: 0,
      umbralCriticoCent: 5000,
      agrupadores: [{ id: agr1, tipo: 'Competencia', nombre: 'Cantidad', orden: 1 }],
      valores: [
        { valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', aliasCaptura: 'C', color: '#00B050' },
        { valor: 'PARCIAL', etiqueta: 'Parciales', simbolo: '●', aliasCaptura: 'P', color: '#FACC15' },
        { valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', aliasCaptura: 'X', color: '#FF0000' },
        { valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', aliasCaptura: '-', color: '#9CA3AF' },
      ],
      items: [
        { id: p1, agrupadorId: agr1, codigo: 'P1', descripcion: 'Preg 1', puntajeMaximoCent: 100, orden: 1 },
        { id: p2, agrupadorId: agr1, codigo: 'P2', descripcion: 'Preg 2', puntajeMaximoCent: 100, orden: 2 },
      ],
      niveles: [
        { id: desempaquetarO(crearNivelLogroId('n1'), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 100 },
        { id: desempaquetarO(crearNivelLogroId('n2'), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 100, limiteSuperiorCent: 200 },
      ],
    };

    const buffer = await generarPlantillaExcel({
      institucionId: instId,
      institucionNombre: 'IE 1001 San Martín',
      aulaId,
      aulaEtiqueta: '1.° A',
      areaNombre: 'Matemática',
      instrumentoNombre: 'Diagnóstica 1.°',
      evaluacionAulaId: evId,
      versionEstructura: 1,
      generadoPor: desempaquetarO(crearUsuarioId('doc-1'), '' as never),
      config,
      estudiantes: [
        { matriculaId: m1, ordenLista: 1, codigo: 'E01', nombreCompleto: 'Quispe, Ana', retirado: false },
        { matriculaId: m2, ordenLista: 2, codigo: null, nombreCompleto: 'Flores, Luis', retirado: false },
        { matriculaId: mRet, ordenLista: 3, codigo: null, nombreCompleto: 'Retirado, Juan', retirado: true },
      ],
      celdas: new Map<ClaveCelda, ValorCelda>([
        [claveCelda(m1, p1), { tipo: 'ITEM', valor: 'CORRECTA' }],
      ]),
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(aArrayBufferEstricto(buffer));

    const wsResp = wb.getWorksheet('Respuestas');
    const wsListas = wb.getWorksheet('_listas');
    const wsMeta = wb.getWorksheet('_mapcolor_meta');

    expect(wsResp).toBeDefined();
    expect(wsListas?.state).toBe('veryHidden');
    expect(wsMeta?.state).toBe('veryHidden');

    // Solo estudiantes activos (mRet excluido) y código opcional vacío para m2 (CL-35)
    expect(wsResp?.getCell('C6').value).toBe('Quispe, Ana');
    expect(wsResp?.getCell('D6').value).toBe('√');
    expect(wsResp?.getCell('B7').value).toBe('');
    expect(wsResp?.getCell('C7').value).toBe('Flores, Luis');
    expect(wsResp?.getCell('C8').value).toBeNull();

    // _listas omite Parcial (●) porque permiteParcial = false (CL-8)
    const valoresLista: string[] = [];
    wsListas?.eachRow((r) => {
      const val = r.getCell(1).value;
      if (typeof val === 'string') valoresLista.push(val);
    });
    expect(valoresLista).toEqual(['√', 'x', '−']);

    // Firma SHA-256 de 64 hex chars presente en _mapcolor_meta
    let firma = '';
    wsMeta?.eachRow((r) => {
      if (r.getCell(1).value === 'firma_sha256') {
        firma = String(r.getCell(2).value ?? '');
      }
    });
    expect(firma).toMatch(/^[a-f0-9]{64}$/);
  });
});
