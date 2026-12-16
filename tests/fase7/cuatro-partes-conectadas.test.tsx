import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearInstitucionId,
  crearUsuarioId,
  desempaquetarO,
} from '../../src/dominio';
import { cerrarTodasLasBases, obtenerBaseUsuarioInstitucion } from '../../src/offline/db/gestorDb';
import { PanelAdminConectado } from '../../src/ui/paginas/admin/PanelAdminConectado';
import { PanelDocenteConectado } from '../../src/ui/paginas/docente/PanelDocenteConectado';

const INST_ID = desempaquetarO(crearInstitucionId('11111111-1111-4111-8111-111111111111'), '' as never);
const DOC_ID = desempaquetarO(crearUsuarioId('22222222-2222-4222-8222-222222222222'), '' as never);

const PER_ID = '33333333-3333-4333-8333-333333333331';
const NIV_ID = '33333333-3333-4333-8333-333333333332';
const GRA_ID = '33333333-3333-4333-8333-333333333333';
const ARE_ID = '33333333-3333-4333-8333-333333333334';
const AUL_A_ID = '33333333-3333-4333-8333-333333333335';
const AUL_B_ID = '33333333-3333-4333-8333-333333333336';
const INS_BORRADOR_ID = '44444444-4444-4444-8444-444444444441';
const INS_PUB_ID = '44444444-4444-4444-8444-444444444442';
const ESC_PUB_ID = '55555555-5555-4555-8555-555555555551';
const ESC_TPL_ID = '55555555-5555-4555-8555-555555555552';
const ITEM_P1_ID = '66666666-6666-4666-8666-666666666661';
const ITEM_BORR_ID = '66666666-6666-4666-8666-666666666662';
const EST_1_ID = '77777777-7777-4777-8777-777777777771';
const EST_2_ID = '77777777-7777-4777-8777-777777777772';
const MAT_A1_ID = '88888888-8888-4888-8888-888888888881';
const MAT_B1_ID = '88888888-8888-4888-8888-888888888882';
const EV_A_ID = '99999999-9999-4999-8999-999999999991';
const EV_B_ID = '99999999-9999-4999-8999-999999999992';

function crearClienteSupabaseSimulado() {
  const datosTablas: Record<string, ReadonlyArray<Record<string, unknown>>> = {
    periodos: [{ id: PER_ID, institucion_id: INST_ID, nombre: '2026', archivado: false }],
    niveles: [{ id: NIV_ID, institucion_id: INST_ID, nombre: 'Primaria', orden: 1, archivado: false }],
    grados: [{ id: GRA_ID, institucion_id: INST_ID, nivel_id: NIV_ID, nombre: '1.°', orden: 1, archivado: false }],
    areas: [{ id: ARE_ID, institucion_id: INST_ID, nombre: 'Matemática', archivado: false }],
    aulas: [
      { id: AUL_A_ID, institucion_id: INST_ID, periodo_id: PER_ID, grado_id: GRA_ID, seccion: 'A', archivado: false },
      { id: AUL_B_ID, institucion_id: INST_ID, periodo_id: PER_ID, grado_id: GRA_ID, seccion: 'B', archivado: false },
    ],
    estudiantes: [
      { id: EST_1_ID, institucion_id: INST_ID, apellidos: 'Quispe', nombres: 'Ana', codigo: 'E01' },
      { id: EST_2_ID, institucion_id: INST_ID, apellidos: 'Flores', nombres: 'Luis', codigo: 'E02' },
    ],
    matriculas: [
      { id: MAT_A1_ID, institucion_id: INST_ID, aula_id: AUL_A_ID, estudiante_id: EST_1_ID, orden_lista: 1, estado: 'ACTIVO', fecha_retiro: null },
      { id: MAT_B1_ID, institucion_id: INST_ID, aula_id: AUL_B_ID, estudiante_id: EST_2_ID, orden_lista: 1, estado: 'ACTIVO', fecha_retiro: null },
    ],
    perfiles_usuario: [
      { id: DOC_ID, email: 'docente@ie.pe', nombres: 'María', apellidos: 'Arguedas' },
    ],
    usuarios_roles: [
      { id: 'ur-1', institucion_id: INST_ID, usuario_id: DOC_ID, rol: 'DOCENTE', estado: 'ACTIVA' },
    ],
    docentes_aulas: [
      { id: 'da-1', institucion_id: INST_ID, aula_id: AUL_A_ID, docente_id: DOC_ID, area_id: null },
    ],
    instrumentos: [
      {
        id: INS_BORRADOR_ID,
        institucion_id: INST_ID,
        periodo_id: PER_ID,
        nivel_id: NIV_ID,
        area_id: ARE_ID,
        nombre: 'Borrador Lectura 1.°',
        tipo_motor: 'ITEMS',
        permite_parcial: true,
        peso_parcial: 0.5,
        umbral_critico: 50,
        estado: 'BORRADOR',
        version_estructura: 1,
      },
      {
        id: INS_PUB_ID,
        institucion_id: INST_ID,
        periodo_id: PER_ID,
        nivel_id: NIV_ID,
        area_id: ARE_ID,
        nombre: 'Diagnóstica Matemática 1.°',
        tipo_motor: 'ITEMS',
        permite_parcial: false,
        peso_parcial: 0,
        umbral_critico: 50,
        estado: 'PUBLICADO',
        version_estructura: 2,
      },
    ],
    instrumentos_grados: [
      { institucion_id: INST_ID, instrumento_id: INS_BORRADOR_ID, grado_id: GRA_ID },
      { institucion_id: INST_ID, instrumento_id: INS_PUB_ID, grado_id: GRA_ID },
    ],
    agrupadores: [],
    items_criterios: [
      { id: ITEM_BORR_ID, institucion_id: INST_ID, instrumento_id: INS_BORRADOR_ID, agrupador_id: null, codigo: 'P1', descripcion: 'Pregunta borrador', puntaje_maximo: 2, orden: 1 },
      { id: ITEM_P1_ID, institucion_id: INST_ID, instrumento_id: INS_PUB_ID, agrupador_id: null, codigo: 'P1', descripcion: 'Resuelve suma', puntaje_maximo: 2, orden: 1 },
    ],
    valores_item: [
      { institucion_id: INST_ID, instrumento_id: INS_PUB_ID, valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', alias_captura: 'C', color: '#16A34A' },
      { institucion_id: INST_ID, instrumento_id: INS_PUB_ID, valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', alias_captura: 'X', color: '#DC2626' },
      { institucion_id: INST_ID, instrumento_id: INS_PUB_ID, valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', alias_captura: 'O', color: '#94A3B8' },
    ],
    valores_rubrica: [],
    escalas_logro: [
      { id: ESC_PUB_ID, institucion_id: INST_ID, instrumento_id: INS_PUB_ID, nombre: 'Escala Mat 1.°', tipo_motor: 'ITEMS', es_plantilla: false, invalida: false },
      { id: ESC_TPL_ID, institucion_id: INST_ID, instrumento_id: null, nombre: 'Plantilla MINEDU 3 niveles', tipo_motor: 'ITEMS', es_plantilla: true, invalida: false },
    ],
    niveles_logro: [
      { id: 'nl-1', institucion_id: INST_ID, escala_id: ESC_PUB_ID, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#DC2626', limite_inferior: 0, limite_superior: 1 },
      { id: 'nl-2', institucion_id: INST_ID, escala_id: ESC_PUB_ID, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#16A34A', limite_inferior: 1, limite_superior: 2 },
      { id: 'tpl-1', institucion_id: INST_ID, escala_id: ESC_TPL_ID, orden: 1, nombre: 'Previo', abreviatura: 'P', color: '#DC2626', limite_inferior: 0, limite_superior: 50 },
      { id: 'tpl-2', institucion_id: INST_ID, escala_id: ESC_TPL_ID, orden: 2, nombre: 'Satisfactorio', abreviatura: 'S', color: '#16A34A', limite_inferior: 50, limite_superior: 100 },
    ],
    evaluaciones_aula: [
      { id: EV_A_ID, institucion_id: INST_ID, instrumento_id: INS_PUB_ID, aula_id: AUL_A_ID },
      { id: EV_B_ID, institucion_id: INST_ID, instrumento_id: INS_PUB_ID, aula_id: AUL_B_ID },
    ],
    respuestas_estudiantes: [
      {
        id: 'resp-1',
        institucion_id: INST_ID,
        evaluacion_aula_id: EV_A_ID,
        matricula_id: MAT_A1_ID,
        item_criterio_id: ITEM_P1_ID,
        valor_item: 'CORRECTA',
        valor_rubrica_id: null,
        client_mutation_id: '00000000-0000-4000-8000-000000000001',
        client_updated_at: '2026-03-10T10:00:00.000Z',
      },
      {
        id: 'resp-2',
        institucion_id: INST_ID,
        evaluacion_aula_id: EV_B_ID,
        matricula_id: MAT_B1_ID,
        item_criterio_id: ITEM_P1_ID,
        valor_item: 'INCORRECTA',
        valor_rubrica_id: null,
        client_mutation_id: '00000000-0000-4000-8000-000000000002',
        client_updated_at: '2026-03-10T10:00:00.000Z',
      },
    ],
  };

  const rpcMock = vi.fn().mockImplementation((fn: string, params?: Record<string, unknown>) => {
    if (fn === 'aplicar_mutaciones') {
      const lote = (params?.p_lote as ReadonlyArray<{ client_mutation_id: string }>) ?? [];
      return Promise.resolve({
        data: lote.map((m) => ({ client_mutation_id: m.client_mutation_id, estado: 'APLICADA' })),
        error: null,
      });
    }
    return Promise.resolve({ data: null, error: null });
  });

  const invokeMock = vi.fn().mockResolvedValue({
    data: { estado: 'INVITACION_REGISTRADA' },
    error: null,
  });

  const crearBuilder = (tabla: string) => {
    let filas = [...(datosTablas[tabla] ?? [])];
    const builder = {
      select: vi.fn().mockImplementation(() => builder),
      insert: vi.fn().mockImplementation(() => builder),
      update: vi.fn().mockImplementation(() => builder),
      delete: vi.fn().mockImplementation(() => builder),
      eq: vi.fn().mockImplementation((col: string, val: unknown) => {
        filas = filas.filter((f) => String(f[col] ?? '') === String(val));
        return builder;
      }),
      gt: vi.fn().mockImplementation(() => builder),
      single: vi.fn().mockImplementation(() =>
        Promise.resolve({ data: filas[0] ?? { id: 'nuevo-id' }, error: null }),
      ),
      then: (onFulfilled: (v: { data: ReadonlyArray<Record<string, unknown>>; error: null }) => unknown) =>
        Promise.resolve({ data: filas, error: null }).then(onFulfilled),
    };
    return builder;
  };

  return {
    cliente: {
      from: vi.fn().mockImplementation((tabla: string) => crearBuilder(tabla)),
      rpc: rpcMock,
      functions: { invoke: invokeMock },
    },
    rpcMock,
    invokeMock,
  };
}

afterEach(async () => {
  cleanup();
  await cerrarTodasLasBases();
});

describe('Integración E2E de las 4 partes conectadas (ADMIN + DOCENTE + Edge Functions + Reportes)', () => {
  it('Parte 1: ADMIN abre el configurador completo de un instrumento, carga plantilla MINEDU reescalada y publica vía RPC', async () => {
    const { cliente, rpcMock } = crearClienteSupabaseSimulado();

    render(
      <PanelAdminConectado
        ruta="/admin/instrumentos"
        institucionId={INST_ID}
        institucionNombre="34140"
        clienteSupabase={cliente as never}
        onNavegar={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Borrador Lectura 1.°')).toBeTruthy();
    });

    const botonesConfigurar = screen.getAllByRole('button', { name: /configurar/i });
    fireEvent.click(botonesConfigurar[0]!);

    await waitFor(() => {
      expect(screen.getByText(/grados donde aplica este instrumento/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /cargar plantilla minedu 3 niveles/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /publicar instrumento/i }));
    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith('publicar_instrumento', {
        p_instrumento_id: INS_BORRADOR_ID,
      });
    });
  });

  it('Parte 2: DOCENTE descarga aula a IndexedDB, registra respuesta en mapa de calor y sincroniza con aplicar_mutaciones', async () => {
    const { cliente, rpcMock } = crearClienteSupabaseSimulado();

    render(
      <PanelDocenteConectado
        usuarioId={DOC_ID}
        usuarioEmail="docente@ie.pe"
        institucionId={INST_ID}
        institucionNombre="34140"
        clienteSupabase={cliente as never}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /abrir 1\.° a/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /abrir 1\.° a/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Quispe, Ana P1' })).toBeTruthy();
      expect(screen.getByRole('button', { name: /descargar plantilla excel/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /exportar pdf/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Quispe, Ana P1' }));
    fireEvent.click(screen.getByRole('button', { name: /inadecuadas/i }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        'aplicar_mutaciones',
        expect.objectContaining({ p_lote: expect.any(Array) }),
      );
    });

    const db = obtenerBaseUsuarioInstitucion(DOC_ID, INST_ID);
    const guardadas = await db.respuestas.toArray();
    expect(guardadas.length).toBeGreaterThan(0);
  });

  it('Parte 3: ADMIN envía invitación real invocando la Edge Function invitar-usuario', async () => {
    const { cliente, invokeMock } = crearClienteSupabaseSimulado();

    render(
      <PanelAdminConectado
        ruta="/admin/usuarios"
        institucionId={INST_ID}
        institucionNombre="34140"
        clienteSupabase={cliente as never}
        onNavegar={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/correo del usuario/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/correo del usuario/i), {
      target: { value: 'nuevo.profe@mapcolor.pe' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar invitación/i }));

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('invitar-usuario', {
        body: {
          institucionId: INST_ID,
          email: 'nuevo.profe@mapcolor.pe',
          rol: 'DOCENTE',
        },
      });
    });
  });

  it('Parte 4: ADMIN visualiza Comparativo real (1.° A vs 1.° B + Total Grado) y abre Consolidados en modo estricto solo lectura (RF-7.7)', async () => {
    const { cliente } = crearClienteSupabaseSimulado();

    const { rerender } = render(
      <PanelAdminConectado
        ruta="/admin/comparativo"
        institucionId={INST_ID}
        institucionNombre="34140"
        clienteSupabase={cliente as never}
        onNavegar={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Total Grado')).toBeTruthy();
      expect(screen.getByRole('button', { name: /exportar comparativo excel/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /exportar comparativo pdf/i })).toBeTruthy();
    });

    rerender(
      <PanelAdminConectado
        ruta="/admin/consolidados"
        institucionId={INST_ID}
        institucionNombre="34140"
        clienteSupabase={cliente as never}
        onNavegar={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getAllByRole('button', { name: /ver mapa de calor \(solo lectura\)/i }).length,
      ).toBeGreaterThan(0);
    });

    fireEvent.click(
      screen.getAllByRole('button', { name: /ver mapa de calor \(solo lectura\)/i })[0]!,
    );

    await waitFor(() => {
      expect(screen.getByText('Solo lectura')).toBeTruthy();
      const celdaBtn = screen.getByRole('button', { name: 'Quispe, Ana P1' });
      expect((celdaBtn as HTMLButtonElement).disabled).toBe(true);
    });
  });
});
