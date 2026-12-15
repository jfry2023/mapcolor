import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ExcelJS from 'exceljs';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  esErr,
  esOk,
  type ClaveCelda,
  type ConfiguracionInstrumentoItems,
  type ValorCelda,
} from '../../src/dominio';
import { calcularDiffPlantilla } from '../../src/documentos/plantilla/diffPlantilla';
import { generarPlantillaExcel } from '../../src/documentos/plantilla/generarPlantilla';
import { aArrayBufferEstricto } from '../../src/documentos/plantilla/leerPlantilla';
import { normalizarEntradaCelda } from '../../src/documentos/plantilla/normalizarSimbolo';
import { validarPlantillaExcel } from '../../src/documentos/plantilla/validarPlantilla';
import { CargaPlantillaModal } from '../../src/ui/paginas/docente/CargaPlantillaModal';

afterEach(() => {
  cleanup();
});

const instId = desempaquetarO(crearInstitucionId('inst-1'), '' as never);
const aulaId = desempaquetarO(crearAulaId('aula-1a'), '' as never);
const evId = desempaquetarO(crearEvaluacionAulaId('ev-1'), '' as never);
const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);
const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);
const agr1 = desempaquetarO(crearAgrupadorId('agr-1'), '' as never);
const p1 = desempaquetarO(crearItemCriterioId('p1'), '' as never);
const p2 = desempaquetarO(crearItemCriterioId('p2'), '' as never);
const m1 = desempaquetarO(crearMatriculaId('m1'), '' as never);

const configBase: ConfiguracionInstrumentoItems = {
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
    { id: p1, agrupadorId: agr1, codigo: 'P1', descripcion: 'P1', puntajeMaximoCent: 100, orden: 1 },
    { id: p2, agrupadorId: agr1, codigo: 'P2', descripcion: 'P2', puntajeMaximoCent: 100, orden: 2 },
  ],
  niveles: [
    { id: desempaquetarO(crearNivelLogroId('n1'), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 100 },
    { id: desempaquetarO(crearNivelLogroId('n2'), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 100, limiteSuperiorCent: 200 },
  ],
};

describe('T37 — Validador estricto, normalizador, diffPlantilla y CargaPlantillaModal (RF-10.1..10.6, RNF-7, CL-16, CL-17, CL-25, CL-28)', () => {
  it('normaliza símbolos y alias equivalentes (-/minus/em-dash, x/×, mayúsculas/minúsculas, CL-25)', () => {
    expect(normalizarEntradaCelda('×', configBase)).toEqual({ tipo: 'ITEM', valor: 'INCORRECTA' });
    expect(normalizarEntradaCelda('—', configBase)).toEqual({ tipo: 'ITEM', valor: 'OMITIDA' });
    expect(normalizarEntradaCelda(' c ', configBase)).toEqual({ tipo: 'ITEM', valor: 'CORRECTA' });
    expect(normalizarEntradaCelda('p', configBase)).toBeNull(); // permiteParcial = false
  });

  it('valida plantilla oficial, trata vacías como sin cambios (CL-28) y rechaza >5MB, firma alterada o versión obsoleta (CL-16, RF-10.6)', async () => {
    const estudiantes = [
      { matriculaId: m1, ordenLista: 1, codigo: null, nombreCompleto: 'Quispe, Ana', retirado: false },
    ];
    const celdasActuales = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(m1, p1), { tipo: 'ITEM', valor: 'CORRECTA' }],
    ]);

    const plantillaBuf = await generarPlantillaExcel({
      institucionId: instId,
      institucionNombre: 'IE 1001',
      aulaId,
      aulaEtiqueta: '1.° A',
      areaNombre: 'Matemática',
      instrumentoNombre: 'Diag',
      evaluacionAulaId: evId,
      versionEstructura: 1,
      generadoPor: desempaquetarO(crearUsuarioId('doc-1'), '' as never),
      config: configBase,
      estudiantes,
      celdas: celdasActuales,
    });

    // Editar plantilla: dejar P1 en blanco (debe ser ignoradaEnBlanco, CL-28) y poner '×' en P2 (nueva)
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(aArrayBufferEstricto(plantillaBuf));
    const ws = wb.getWorksheet('Respuestas')!;
    ws.getCell('D6').value = '';
    ws.getCell('E6').value = '×';
    const editado = new Uint8Array(await wb.xlsx.writeBuffer());

    const contexto = {
      institucionId: instId,
      aulaId,
      evaluacionAulaId: evId,
      instrumentoId: insId,
      versionEstructuraVigente: 1,
      instrumentoPublicado: true,
      config: configBase,
      estudiantesActuales: estudiantes,
    };

    const resOk = await validarPlantillaExcel(editado, 'plantilla.xlsx', contexto);
    expect(esOk(resOk)).toBe(true);
    if (!esOk(resOk)) return;

    const diff = calcularDiffPlantilla(celdasActuales, resOk.valor.celdasLeidas);
    expect(diff.nuevas).toHaveLength(1);
    expect(diff.nuevas[0]?.valor).toEqual({ tipo: 'ITEM', valor: 'INCORRECTA' });
    expect(diff.ignoradasEnBlanco).toBe(1); // P1 no se borra (CL-28)

    // Rechazo por versión obsoleta (RF-10.6)
    const resObsoleta = await validarPlantillaExcel(editado, 'plantilla.xlsx', {
      ...contexto,
      versionEstructuraVigente: 2,
    });
    expect(esErr(resObsoleta) && resObsoleta.error.some((e) => e.codigo === 'VERSION_INSTRUMENTO_OBSOLETA')).toBe(true);

    // Rechazo por tamaño > 5 MB (RNF-7)
    const grande = new Uint8Array(5 * 1024 * 1024 + 10);
    const resGrande = await validarPlantillaExcel(grande, 'grande.xlsx', contexto);
    expect(esErr(resGrande) && resGrande.error.some((e) => e.codigo === 'ARCHIVO_DEMASIADO_GRANDE')).toBe(true);

    // Rechazo por firma alterada (CL-16)
    const wsMeta = wb.getWorksheet('_mapcolor_meta')!;
    wsMeta.eachRow((r) => {
      if (r.getCell(1).value === 'firma_sha256') {
        r.getCell(2).value = '0'.repeat(64);
      }
    });
    const alterada = new Uint8Array(await wb.xlsx.writeBuffer());
    const resFirma = await validarPlantillaExcel(alterada, 'alterada.xlsx', contexto);
    expect(esErr(resFirma) && resFirma.error.some((e) => e.codigo === 'FIRMA_ESTRUCTURA_INVALIDA')).toBe(true);
  });

  it('CargaPlantillaModal muestra vista previa detallada y ejecuta confirmación (RF-10.4, RF-10.5)', () => {
    const onConfirmar = vi.fn();
    render(
      <CargaPlantillaModal
        vistaPrevia={{
          nuevas: [{ matriculaId: m1, itemCriterioId: p2, valor: { tipo: 'ITEM', valor: 'INCORRECTA' } }],
          modificadas: [],
          ignoradasEnBlanco: 1,
          sinCambios: 0,
        }}
        errores={[]}
        onConfirmar={onConfirmar}
        onCancelar={vi.fn()}
      />,
    );

    expect(screen.getByText(/1 nuevas/i)).toBeTruthy();
    expect(screen.getByText(/1 en blanco ignoradas/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /confirmar carga/i }));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
  });
});
