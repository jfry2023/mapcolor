import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  claveCelda,
  crearAreaId,
  crearAulaId,
  crearEscalaId,
  crearGradoId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearNivelId,
  crearNivelLogroId,
  crearPeriodoId,
  desempaquetarO,
  esOk,
  type ClaveCelda,
  type ConfiguracionInstrumentoItems,
  type ValorCelda,
} from '../../src/dominio';
import { calcularMapaCalor, compararGrupos, compararSecciones } from '../../src/motor';
import { ComparativoPage } from '../../src/ui/paginas/admin/ComparativoPage';
import { ConsolidadosPage } from '../../src/ui/paginas/admin/ConsolidadosPage';

afterEach(() => {
  cleanup();
});

function crearConfig(idStr: string, nivelesCant: 2 | 3): ConfiguracionInstrumentoItems {
  const insId = desempaquetarO(crearInstrumentoId(idStr), '' as never);
  const escId = desempaquetarO(crearEscalaId(`esc-${idStr}`), '' as never);
  const p1 = desempaquetarO(crearItemCriterioId(`${idStr}-p1`), '' as never);
  const p2 = desempaquetarO(crearItemCriterioId(`${idStr}-p2`), '' as never);

  const niveles =
    nivelesCant === 2
      ? [
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n1`), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 100 },
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n2`), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 100, limiteSuperiorCent: 200 },
        ]
      : [
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n1`), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 100 },
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n2`), '' as never), escalaId: escId, orden: 2, nombre: 'Proceso', abreviatura: 'P', color: '#FACC15', limiteInferiorCent: 100, limiteSuperiorCent: 150 },
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n3`), '' as never), escalaId: escId, orden: 3, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 150, limiteSuperiorCent: 200 },
        ];

  return {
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
    niveles,
  };
}

describe('T35 — Paneles ADMIN de Comparativo (1.° A vs. 1.° B, grados/niveles) y Consolidados (RF-11.3..11.7, CL-34)', () => {
  it('renderiza comparativo lado a lado con Total Grado y separa distribuciones cuando las escalas son incompatibles (RF-11.3, RF-11.7, CL-34)', () => {
    const cfg2 = crearConfig('m1', 2);
    const cfg3 = crearConfig('m6', 3);

    const mA = desempaquetarO(crearMatriculaId('mA'), '' as never);
    const mB = desempaquetarO(crearMatriculaId('mB'), '' as never);
    const m6 = desempaquetarO(crearMatriculaId('m6'), '' as never);

    const celdasA = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(mA, cfg2.items[0]!.id), { tipo: 'ITEM', valor: 'INCORRECTA' }],
      [claveCelda(mA, cfg2.items[1]!.id), { tipo: 'ITEM', valor: 'INCORRECTA' }],
    ]);
    const celdasB = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(mB, cfg2.items[0]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(mB, cfg2.items[1]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
    ]);

    const compSec = compararSecciones(cfg2, [
      { aulaId: desempaquetarO(crearAulaId('a1'), '' as never), etiqueta: '1.° A', estudiantes: [{ matriculaId: mA, retirado: false }], celdas: celdasA },
      { aulaId: desempaquetarO(crearAulaId('a2'), '' as never), etiqueta: '1.° B', estudiantes: [{ matriculaId: mB, retirado: false }], celdas: celdasB },
    ]);
    expect(esOk(compSec)).toBe(true);
    if (!esOk(compSec)) return;

    const r6 = calcularMapaCalor({
      config: cfg3,
      estudiantes: [{ matriculaId: m6, retirado: false }],
      celdas: new Map<ClaveCelda, ValorCelda>([
        [claveCelda(m6, cfg3.items[0]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
        [claveCelda(m6, cfg3.items[1]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
      ]),
    });
    expect(esOk(r6)).toBe(true);
    if (!esOk(r6)) return;

    const compGrupos = compararGrupos([
      { etiqueta: '1.° Primaria', niveles: cfg2.niveles, resultado: compSec.valor.totalGrado },
      { etiqueta: '6.° Primaria', niveles: cfg3.niveles, resultado: r6.valor },
    ]);

    render(
      <ComparativoPage
        titulo="Comparativo Matemática — 1.° Primaria"
        comparativoSecciones={compSec.valor}
        comparativoGrupos={compGrupos}
      />,
    );

    expect(screen.getByText('1.° A')).toBeTruthy();
    expect(screen.getByText('1.° B')).toBeTruthy();
    expect(screen.getByText('Total Grado')).toBeTruthy();
    expect(screen.getByText(/escalas incompatibles/i)).toBeTruthy();
    expect(screen.getByText('1.° Primaria')).toBeTruthy();
    expect(screen.getByText('6.° Primaria')).toBeTruthy();
  });

  it('ConsolidadosPage filtra evaluaciones por periodo, nivel, área y grado (RF-11.4)', () => {
    const cfg = crearConfig('c1', 2);
    const m1 = desempaquetarO(crearMatriculaId('mc1'), '' as never);
    const res = calcularMapaCalor({
      config: cfg,
      estudiantes: [{ matriculaId: m1, retirado: false }],
      celdas: new Map<ClaveCelda, ValorCelda>([
        [claveCelda(m1, cfg.items[0]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
        [claveCelda(m1, cfg.items[1]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
      ]),
    });
    expect(esOk(res)).toBe(true);
    if (!esOk(res)) return;

    const per2026 = desempaquetarO(crearPeriodoId('p-2026'), '' as never);
    const nivPrim = desempaquetarO(crearNivelId('n-prim'), '' as never);
    const areaMat = desempaquetarO(crearAreaId('ar-mat'), '' as never);
    const gra1 = desempaquetarO(crearGradoId('g-1'), '' as never);
    const gra6 = desempaquetarO(crearGradoId('g-6'), '' as never);

    render(
      <ConsolidadosPage
        periodos={[{ id: per2026, nombre: '2026' }]}
        niveles={[{ id: nivPrim, nombre: 'Primaria' }]}
        areas={[{ id: areaMat, nombre: 'Matemática' }]}
        grados={[
          { id: gra1, nombre: '1.°' },
          { id: gra6, nombre: '6.°' },
        ]}
        registros={[
          {
            periodoId: per2026,
            nivelId: nivPrim,
            areaId: areaMat,
            gradoId: gra1,
            instrumentoId: cfg.instrumentoId,
            aulaId: desempaquetarO(crearAulaId('a1'), '' as never),
            etiquetaAula: '1.° A',
            resultado: res.valor,
          },
          {
            periodoId: per2026,
            nivelId: nivPrim,
            areaId: areaMat,
            gradoId: gra6,
            instrumentoId: cfg.instrumentoId,
            aulaId: desempaquetarO(crearAulaId('a6'), '' as never),
            etiquetaAula: '6.° A',
            resultado: res.valor,
          },
        ]}
      />,
    );

    expect(screen.getByText('1.° A')).toBeTruthy();
    expect(screen.getByText('6.° A')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/filtrar por grado/i), { target: { value: gra1 } });
    expect(screen.getByText('1.° A')).toBeTruthy();
    expect(screen.queryByText('6.° A')).toBeNull();
  });
});
