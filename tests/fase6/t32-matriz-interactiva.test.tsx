import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  claveCelda,
  crearAgrupadorId,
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
import { MapaCalorAulaPage } from '../../src/ui/paginas/docente/MapaCalorAulaPage';

afterEach(() => {
  cleanup();
});

describe('T32 — Matriz responsiva del Mapa de Calor con encabezados fijos, símbolos WCAG y resúmenes (RF-2.5, RF-7.1, RF-7.2, RF-7.5, RF-7.6)', () => {
  it('renderiza encabezados de agrupadores, símbolos visibles, conteos por estudiante, estados RETIRADO/INCOMPLETO/SIN_EVALUAR y pie de ítems', () => {
    const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);
    const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);
    const agr1 = desempaquetarO(crearAgrupadorId('agr-1'), '' as never);
    const p1 = desempaquetarO(crearItemCriterioId('p1'), '' as never);
    const p2 = desempaquetarO(crearItemCriterioId('p2'), '' as never);
    const m1 = desempaquetarO(crearMatriculaId('m1'), '' as never);
    const m2 = desempaquetarO(crearMatriculaId('m2'), '' as never);
    const m3 = desempaquetarO(crearMatriculaId('m3'), '' as never);
    const mRet = desempaquetarO(crearMatriculaId('mRet'), '' as never);

    const config: ConfiguracionInstrumentoItems = {
      instrumentoId: insId,
      tipoMotor: 'ITEMS',
      permiteParcial: true,
      pesoParcialCent: 50,
      umbralCriticoCent: 5000,
      agrupadores: [{ id: agr1, tipo: 'Competencia', nombre: 'Resuelve problemas de cantidad', orden: 1 }],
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

    const filasEstudiantes = [
      { matriculaId: m1, ordenLista: 1, codigo: 'E01', nombreCompleto: 'Quispe, Ana', retirado: false },
      { matriculaId: m2, ordenLista: 2, codigo: null, nombreCompleto: 'Flores, Luis', retirado: false },
      { matriculaId: m3, ordenLista: 3, codigo: null, nombreCompleto: 'Ramos, Eva', retirado: false },
      { matriculaId: mRet, ordenLista: 4, codigo: null, nombreCompleto: 'Torres, Hugo', retirado: true },
    ];

    const celdas = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(m1, p1), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(m1, p2), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(m2, p1), { tipo: 'ITEM', valor: 'INCORRECTA' }], // INCOMPLETO
    ]);

    const calc = calcularMapaCalor({
      config,
      estudiantes: filasEstudiantes.map((f) => ({ matriculaId: f.matriculaId, retirado: f.retirado })),
      celdas,
    });
    expect(esOk(calc)).toBe(true);
    if (!esOk(calc)) return;

    render(
      <MapaCalorAulaPage
        tituloAula="1.° A — Matemática"
        config={config}
        estudiantes={filasEstudiantes}
        celdas={celdas}
        resultado={calc.valor}
        soloLectura={false}
      />,
    );

    expect(screen.getByText('Resuelve problemas de cantidad')).toBeTruthy();
    expect(screen.getByText('Quispe, Ana')).toBeTruthy();
    expect(screen.getAllByText('√').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('INCOMPLETO (1/2)')).toBeTruthy();
    expect(screen.getByText('SIN EVALUAR')).toBeTruthy();
    expect(screen.getByText('RETIRADO')).toBeTruthy();
    expect(screen.getAllByText(/100\.00%/).length).toBeGreaterThanOrEqual(1);
  });
});
