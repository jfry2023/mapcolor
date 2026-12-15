import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearAulaId,
  crearEvaluacionAulaId,
  crearItemCriterioId,
  crearMatriculaId,
  crearMutacionId,
  desempaquetarO,
} from '../../src/dominio';
import { IndicadorSync } from '../../src/ui/componentes/IndicadorSync/IndicadorSync';
import { MisAulasPage } from '../../src/ui/paginas/docente/MisAulasPage';
import { NoSincronizadosPage } from '../../src/ui/paginas/docente/NoSincronizadosPage';

afterEach(() => {
  cleanup();
});

describe('T31 — IndicadorSync, MisAulasPage con descarga offline y bandeja NoSincronizadosPage (RF-1.3, RF-8.5, RF-8.7, RF-8.9, CL-12..14)', () => {
  it('muestra estado de conexión, conteo de pendientes/rechazadas y alerta de RELOJ_ADELANTADO (RF-8.5, CL-12)', () => {
    render(
      <IndicadorSync
        enLinea={false}
        pendientes={4}
        rechazadas={2}
        alertaRelojAdelantado={true}
      />,
    );

    expect(screen.getByText(/sin conexión/i)).toBeTruthy();
    expect(screen.getByText(/4 pendientes/i)).toBeTruthy();
    expect(screen.getByText(/2 no sincronizados/i)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/reloj/i);
  });

  it('al abrir un aula con red dispara descarga de snapshot a IndexedDB (RF-8.9)', () => {
    const onAbrirAula = vi.fn();
    const aulaId = desempaquetarO(crearAulaId('a-1a'), '' as never);
    const evId = desempaquetarO(crearEvaluacionAulaId('ev-1'), '' as never);

    render(
      <MisAulasPage
        enLinea={true}
        aulas={[
          {
            aulaId,
            evaluacionAulaId: evId,
            etiquetaAula: '1.° A — Matemática',
            instrumentoNombre: 'Diagnóstica 1.°',
            descargadaOffline: false,
          },
        ]}
        onAbrirAula={onAbrirAula}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /abrir 1\.° A/i }));
    expect(onAbrirAula).toHaveBeenCalledWith({
      aulaId,
      evaluacionAulaId: evId,
      descargarSnapshot: true,
    });
  });

  it('permite exportar a JSON y descartar con confirmación las mutaciones rechazadas (RF-8.7, CL-13, CL-14)', () => {
    const onExportar = vi.fn();
    const onDescartar = vi.fn();
    const mutId = desempaquetarO(
      crearMutacionId('11111111-1111-4111-8111-111111111111'),
      '' as never,
    );

    render(
      <NoSincronizadosPage
        rechazadas={[
          {
            clientMutationId: mutId,
            evaluacionAulaId: desempaquetarO(crearEvaluacionAulaId('ev-1'), '' as never),
            matriculaId: desempaquetarO(crearMatriculaId('m-1'), '' as never),
            itemCriterioId: desempaquetarO(crearItemCriterioId('p-1'), '' as never),
            valor: { tipo: 'ITEM', valor: 'CORRECTA' },
            motivo: 'INSTRUMENTO_CERRADO',
            rechazadaEn: '2026-03-10T10:00:00.000Z',
          },
        ]}
        onExportarJson={onExportar}
        onDescartar={onDescartar}
      />,
    );

    expect(screen.getByText(/INSTRUMENTO_CERRADO/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /exportar respaldo json/i }));
    expect(onExportar).toHaveBeenCalledTimes(1);

    // Descartar requiere confirmación explícita en UI
    fireEvent.click(screen.getByRole('button', { name: /descartar/i }));
    expect(onDescartar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /confirmar descarte/i }));
    expect(onDescartar).toHaveBeenCalledWith(mutId);
  });
});
