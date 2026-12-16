import { useState, type FormEvent } from 'react';
import type {
  AgrupadorId,
  ConfiguracionInstrumento,
  DominioEscalaCent,
  EscalaId,
  EscalaLogro,
  Grado,
  GradoId,
  InstitucionId,
  InstrumentoId,
  InstrumentoResumen,
  NivelLogro,
  NivelLogroId,
  ValorItemConfig,
} from '../../../dominio';
import { aCent, divRedondeada, formatearCent } from '../../../motor';
import {
  EditorEscala,
  type PlantillaEscalaProp,
} from '../../componentes/EditorEscala/EditorEscala';
import { EditorInstrumentoPage } from './EditorInstrumentoPage';

export interface QueryEscrituraRaw {
  select: (
    cols: string,
  ) => QueryEscrituraRaw &
    PromiseLike<{
      readonly data: ReadonlyArray<Record<string, unknown>> | null;
      readonly error: { readonly message: string } | null;
    }>;
  insert: (fila: Record<string, unknown> | ReadonlyArray<Record<string, unknown>>) => QueryEscrituraRaw &
    PromiseLike<{
      readonly data: ReadonlyArray<Record<string, unknown>> | null;
      readonly error: { readonly message: string } | null;
    }>;
  update: (fila: Record<string, unknown>) => QueryEscrituraRaw;
  delete: () => QueryEscrituraRaw;
  eq: (
    col: string,
    val: unknown,
  ) => QueryEscrituraRaw &
    PromiseLike<{
      readonly data: ReadonlyArray<Record<string, unknown>> | null;
      readonly error: { readonly message: string } | null;
    }>;
  single: () => Promise<{
    readonly data: Record<string, unknown> | null;
    readonly error: { readonly message: string } | null;
  }>;
}

export interface ClienteEscrituraInstrumentoRaw {
  from: (tabla: string) => QueryEscrituraRaw;
  rpc: (
    fn: string,
    params?: Record<string, unknown>,
  ) => Promise<{ readonly data: unknown; readonly error: { readonly message: string } | null }>;
}

export interface PropsConfiguradorInstrumentoCompleto {
  readonly institucionId: InstitucionId;
  readonly instrumento: InstrumentoResumen;
  readonly config: ConfiguracionInstrumento;
  readonly escalaActual: EscalaLogro | null;
  readonly plantillasEscala: ReadonlyArray<EscalaLogro>;
  readonly gradosNivel: ReadonlyArray<Grado>;
  readonly cliente: ClienteEscrituraInstrumentoRaw;
  readonly onVolver: () => void;
  readonly onRecargar: (nuevoSeleccionadoId?: InstrumentoId) => Promise<void>;
}

function reescalarPlantillaADominio(
  plantilla: EscalaLogro,
  dominio: DominioEscalaCent,
  escalaDestinoId: EscalaId,
): PlantillaEscalaProp {
  const nivelesOrdenados = [...plantilla.niveles].sort((a, b) => a.orden - b.orden);
  const pMin = nivelesOrdenados[0]?.limiteInferiorCent ?? 0;
  const pMax = nivelesOrdenados[nivelesOrdenados.length - 1]?.limiteSuperiorCent ?? 10000;
  const rangoOrig = Math.max(1, pMax - pMin);
  const rangoDest = Math.max(1, dominio.maxCent - dominio.minCent);

  if (pMin === dominio.minCent && pMax === dominio.maxCent) {
    return {
      nombre: plantilla.nombre,
      niveles: nivelesOrdenados.map((n, idx) => ({
        ...n,
        id: (`tmp-niv-${idx + 1}`) as NivelLogroId,
        escalaId: escalaDestinoId,
      })),
    };
  }

  let cursorInf = dominio.minCent;
  const niveles: NivelLogro[] = nivelesOrdenados.map((n, idx) => {
    const esUltimo = idx === nivelesOrdenados.length - 1;
    const propSup =
      dominio.minCent +
      divRedondeada((n.limiteSuperiorCent - pMin) * rangoDest, rangoOrig);
    const limSup = esUltimo
      ? dominio.maxCent
      : Math.min(dominio.maxCent - (nivelesOrdenados.length - 1 - idx), Math.max(cursorInf + 1, propSup));

    const adaptado: NivelLogro = {
      id: (`tmp-niv-${idx + 1}`) as NivelLogroId,
      escalaId: escalaDestinoId,
      orden: idx + 1,
      nombre: n.nombre,
      abreviatura: n.abreviatura,
      color: n.color,
      limiteInferiorCent: cursorInf,
      limiteSuperiorCent: limSup,
    };
    cursorInf = limSup;
    return adaptado;
  });

  return { nombre: plantilla.nombre, niveles };
}

function crearNivelesInicialesPorDefecto(
  dominio: DominioEscalaCent,
  escalaId: EscalaId,
  plantillasCompatibles: ReadonlyArray<PlantillaEscalaProp>,
): ReadonlyArray<NivelLogro> {
  if (plantillasCompatibles[0] !== undefined) {
    return plantillasCompatibles[0].niveles;
  }
  const mitad = dominio.minCent + Math.max(1, Math.floor((dominio.maxCent - dominio.minCent) / 2));
  return [
    {
      id: 'tmp-niv-1' as NivelLogroId,
      escalaId,
      orden: 1,
      nombre: 'En inicio',
      abreviatura: 'I',
      color: '#DC2626',
      limiteInferiorCent: dominio.minCent,
      limiteSuperiorCent: mitad,
    },
    {
      id: 'tmp-niv-2' as NivelLogroId,
      escalaId,
      orden: 2,
      nombre: 'Logrado',
      abreviatura: 'L',
      color: '#16A34A',
      limiteInferiorCent: mitad,
      limiteSuperiorCent: dominio.maxCent,
    },
  ];
}

/**
 * Configurador integral ADMIN para instrumentos en BORRADOR, PUBLICADO o CERRADO:
 * grados aplicables (`instrumentos_grados`), agrupadores, preguntas/criterios,
 * escala literal de rúbrica, niveles de logro (`EditorEscala` con plantillas MINEDU)
 * y ciclo de vida (`publicar_instrumento`, `cerrar_instrumento`, `reabrir_instrumento`, `duplicar_instrumento`).
 */
export function ConfiguradorInstrumentoCompleto({
  institucionId,
  instrumento,
  config,
  escalaActual,
  plantillasEscala,
  gradosNivel,
  cliente,
  onVolver,
  onRecargar,
}: PropsConfiguradorInstrumentoCompleto): JSX.Element {
  const esBorrador = instrumento.estado === 'BORRADOR';

  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Agrupadores
  const [tipoAgrupador, setTipoAgrupador] = useState(
    instrumento.tipoMotor === 'ITEMS' ? 'COMPETENCIA' : 'CAPACIDAD',
  );
  const [nombreAgrupador, setNombreAgrupador] = useState('');

  // Preguntas / Criterios
  const itemsActuales =
    config.tipoMotor === 'ITEMS' ? config.items : config.criterios;
  const siguienteNumero = itemsActuales.length + 1;
  const prefijoDefecto = instrumento.tipoMotor === 'ITEMS' ? `P${siguienteNumero}` : `C${siguienteNumero}`;
  const [codigoItem, setCodigoItem] = useState('');
  const [descripcionItem, setDescripcionItem] = useState('');
  const [agrupadorItemId, setAgrupadorItemId] = useState<AgrupadorId | ''>('');
  const [puntajeMaxTexto, setPuntajeMaxTexto] = useState('1.00');

  // Valores de rúbrica (Motor B)
  const [rubCodigo, setRubCodigo] = useState('');
  const [rubEtiqueta, setRubEtiqueta] = useState('');
  const [rubPesoTexto, setRubPesoTexto] = useState('1');
  const [rubColor, setRubColor] = useState('#16A34A');

  // Umbral crítico editable en Motor B
  const [umbralRubricaTexto, setUmbralRubricaTexto] = useState(
    formatearCent(instrumento.umbralCriticoCent),
  );

  const ejecutar = async (
    accion: () => Promise<{ readonly error: { readonly message: string } | null }>,
    textoExito: string,
    nuevoId?: InstrumentoId,
  ): Promise<void> => {
    setError(null);
    setMensaje(null);
    const res = await accion();
    if (res.error !== null) {
      setError(res.error.message);
      return;
    }
    setMensaje(textoExito);
    await onRecargar(nuevoId);
  };

  const manejarToggleGrado = (gradoId: GradoId, marcado: boolean): void => {
    if (marcado) {
      void ejecutar(
        async () => {
          const r = await cliente.from('instrumentos_grados').insert({
            institucion_id: institucionId,
            instrumento_id: instrumento.id,
            grado_id: gradoId,
          });
          return { error: r.error };
        },
        'Grado vinculado al instrumento.',
      );
    } else {
      void ejecutar(
        async () => {
          const r = await cliente
            .from('instrumentos_grados')
            .delete()
            .eq('instrumento_id', instrumento.id)
            .eq('grado_id', gradoId);
          return { error: r.error };
        },
        'Grado desvinculado del instrumento.',
      );
    }
  };

  const manejarCrearAgrupador = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (nombreAgrupador.trim().length === 0) return;
    const maxOrden = config.agrupadores.reduce((m, a) => Math.max(m, a.orden), 0);
    void ejecutar(
      async () => {
        const r = await cliente
          .from('agrupadores')
          .insert({
            institucion_id: institucionId,
            instrumento_id: instrumento.id,
            tipo: tipoAgrupador.trim() || 'COMPETENCIA',
            nombre: nombreAgrupador.trim(),
            orden: maxOrden + 1,
          })
          .select('*')
          .single();
        return { error: r.error };
      },
      `Agrupador "${nombreAgrupador.trim()}" agregado.`,
    ).then(() => setNombreAgrupador(''));
  };

  const manejarCrearItemCriterio = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const cod = (codigoItem.trim() || prefijoDefecto).trim();
    const desc = descripcionItem.trim();
    if (cod.length === 0 || desc.length === 0) return;
    const puntaje =
      instrumento.tipoMotor === 'ITEMS' ? Math.max(0.01, Number(puntajeMaxTexto) || 1) : 1;
    const maxOrden = itemsActuales.reduce((m, it) => Math.max(m, it.orden), 0);

    void ejecutar(
      async () => {
        const r = await cliente
          .from('items_criterios')
          .insert({
            institucion_id: institucionId,
            instrumento_id: instrumento.id,
            agrupador_id: agrupadorItemId === '' ? null : agrupadorItemId,
            codigo: cod,
            descripcion: desc,
            puntaje_maximo: Number(puntaje.toFixed(2)),
            orden: maxOrden + 1,
          })
          .select('*')
          .single();
        return { error: r.error };
      },
      `${instrumento.tipoMotor === 'ITEMS' ? 'Pregunta' : 'Criterio'} "${cod}" agregado.`,
    ).then(() => {
      setCodigoItem('');
      setDescripcionItem('');
    });
  };

  const manejarCrearValorRubrica = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (config.tipoMotor !== 'RUBRICA_CRITERIOS') return;
    const cod = rubCodigo.trim().toUpperCase();
    const etq = rubEtiqueta.trim();
    const peso = Number(rubPesoTexto);
    if (cod.length === 0 || etq.length === 0 || !Number.isFinite(peso)) return;
    const maxOrden = config.valores.reduce((m, v) => Math.max(m, v.orden), 0);

    void ejecutar(
      async () => {
        const r = await cliente
          .from('valores_rubrica')
          .insert({
            institucion_id: institucionId,
            instrumento_id: instrumento.id,
            codigo: cod,
            etiqueta: etq,
            peso: Number(peso.toFixed(2)),
            color: rubColor,
            orden: maxOrden + 1,
          })
          .select('*')
          .single();
        return { error: r.error };
      },
      `Nivel literal "${cod}" agregado a la rúbrica.`,
    ).then(() => {
      setRubCodigo('');
      setRubEtiqueta('');
      setRubPesoTexto(String(peso + 1));
    });
  };

  const manejarSembrarRubricaCneb4 = (): void => {
    void ejecutar(
      async () => {
        await cliente.from('valores_rubrica').delete().eq('instrumento_id', instrumento.id);
        const r = await cliente.from('valores_rubrica').insert([
          { institucion_id: institucionId, instrumento_id: instrumento.id, codigo: 'C', etiqueta: 'En inicio', peso: 1, color: '#DC2626', orden: 1 },
          { institucion_id: institucionId, instrumento_id: instrumento.id, codigo: 'B', etiqueta: 'En proceso', peso: 2, color: '#F59E0B', orden: 2 },
          { institucion_id: institucionId, instrumento_id: instrumento.id, codigo: 'A', etiqueta: 'Logro esperado', peso: 3, color: '#16A34A', orden: 3 },
          { institucion_id: institucionId, instrumento_id: instrumento.id, codigo: 'AD', etiqueta: 'Logro destacado', peso: 4, color: '#2563EB', orden: 4 },
        ]);
        return { error: r.error };
      },
      'Escala literal C=1, B=2, A=3, AD=4 cargada (editable en borrador).',
    );
  };

  const manejarGuardarCabeceraMotorA = (datos: {
    readonly permiteParcial: boolean;
    readonly pesoParcialCent: number;
    readonly umbralCriticoCent: number;
    readonly valoresItem: ReadonlyArray<ValorItemConfig>;
  }): void => {
    void ejecutar(
      async () => {
        const pesoefectivo = datos.permiteParcial
          ? Number((datos.pesoParcialCent / 100).toFixed(2))
          : 0;
        const rIns = await cliente
          .from('instrumentos')
          .update({
            permite_parcial: datos.permiteParcial,
            peso_parcial: pesoefectivo,
            umbral_critico: Number((datos.umbralCriticoCent / 100).toFixed(2)),
          })
          .eq('id', instrumento.id);
        if (rIns.error !== null) return { error: rIns.error };

        await cliente.from('valores_item').delete().eq('instrumento_id', instrumento.id);
        const filasValores = datos.valoresItem
          .filter((v) => datos.permiteParcial || v.valor !== 'PARCIAL')
          .map((v) => ({
            institucion_id: institucionId,
            instrumento_id: instrumento.id,
            valor: v.valor,
            etiqueta: v.etiqueta.trim(),
            simbolo: v.simbolo.trim(),
            alias_captura: v.aliasCaptura.trim().toUpperCase(),
            color: v.color,
          }));
        const rVal = await cliente.from('valores_item').insert(filasValores);
        return { error: rVal.error };
      },
      'Parámetros y símbolos del instrumento guardados.',
    );
  };

  const manejarGuardarUmbralRubrica = (): void => {
    const umbralNum = Number(umbralRubricaTexto);
    if (!Number.isFinite(umbralNum) || umbralNum <= 0 || umbralNum > 100) {
      setError('El umbral crítico debe ser mayor que 0 y hasta 100.');
      return;
    }
    void ejecutar(
      async () => {
        const r = await cliente
          .from('instrumentos')
          .update({ umbral_critico: Number(umbralNum.toFixed(2)) })
          .eq('id', instrumento.id);
        return { error: r.error };
      },
      'Umbral crítico actualizado.',
    );
  };

  // Cálculo del dominio actual de la escala
  let dominioValido: DominioEscalaCent | null = null;
  if (config.tipoMotor === 'ITEMS') {
    const sumaMaxCent = config.items.reduce((acc, it) => acc + it.puntajeMaximoCent, 0);
    if (sumaMaxCent > 0) {
      dominioValido = { minCent: 0, maxCent: sumaMaxCent };
    }
  } else if (config.valores.length >= 2) {
    const pesos = config.valores.map((v) => v.pesoCent);
    const minP = Math.min(...pesos);
    const maxP = Math.max(...pesos);
    if (minP < maxP) {
      dominioValido = { minCent: minP, maxCent: maxP };
    }
  }

  const escalaTempId = (escalaActual?.id ?? 'esc-borrador') as EscalaId;
  const plantillasCompatibles: ReadonlyArray<PlantillaEscalaProp> =
    dominioValido === null
      ? []
      : plantillasEscala
          .filter((p) => p.tipoMotor === instrumento.tipoMotor && p.niveles.length >= 2)
          .map((p) => reescalarPlantillaADominio(p, dominioValido, escalaTempId));

  const nivelesParaEditor: ReadonlyArray<NivelLogro> =
    dominioValido === null
      ? []
      : escalaActual !== null && escalaActual.niveles.length >= 2
        ? escalaActual.niveles
        : crearNivelesInicialesPorDefecto(dominioValido, escalaTempId, plantillasCompatibles);

  const claveEditorEscala = `${instrumento.id}-${escalaActual?.id ?? 'nueva'}-${dominioValido?.minCent ?? 0}-${dominioValido?.maxCent ?? 0}-${escalaActual?.invalida ? 'inv' : 'ok'}`;

  const manejarGuardarEscala = (niveles: ReadonlyArray<NivelLogro>): void => {
    void ejecutar(
      async () => {
        let escalaIdReal = escalaActual?.id ?? null;
        if (escalaIdReal === null) {
          const rEsc = await cliente
            .from('escalas_logro')
            .insert({
              institucion_id: institucionId,
              instrumento_id: instrumento.id,
              nombre: `Escala — ${instrumento.nombre}`,
              tipo_motor: instrumento.tipoMotor,
              es_plantilla: false,
              invalida: false,
            })
            .select('*')
            .single();
          if (rEsc.error !== null || rEsc.data === null) {
            return { error: rEsc.error ?? { message: 'No se pudo crear la escala.' } };
          }
          escalaIdReal = String(rEsc.data.id) as EscalaId;
        } else {
          const rUpd = await cliente
            .from('escalas_logro')
            .update({ invalida: false })
            .eq('id', escalaIdReal);
          if (rUpd.error !== null) return { error: rUpd.error };
          await cliente.from('niveles_logro').delete().eq('escala_id', escalaIdReal);
        }

        const filasNiveles = [...niveles]
          .sort((a, b) => a.orden - b.orden)
          .map((n, idx) => ({
            institucion_id: institucionId,
            escala_id: escalaIdReal,
            orden: idx + 1,
            nombre: n.nombre.trim(),
            abreviatura: n.abreviatura.trim() || n.nombre.trim().slice(0, 2).toUpperCase(),
            color: n.color,
            limite_inferior: Number((n.limiteInferiorCent / 100).toFixed(2)),
            limite_superior: Number((n.limiteSuperiorCent / 100).toFixed(2)),
          }));

        const rNiv = await cliente.from('niveles_logro').insert(filasNiveles);
        return { error: rNiv.error };
      },
      'Escala de logro guardada y validada.',
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onVolver}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          ← Volver a instrumentos
        </button>

        <div className="flex flex-wrap gap-2">
          {instrumento.estado === 'PUBLICADO' && (
            <button
              type="button"
              onClick={() => {
                void ejecutar(
                  () => cliente.rpc('cerrar_instrumento', { p_instrumento_id: instrumento.id }),
                  'Instrumento cerrado. Los docentes ya no pueden modificar respuestas.',
                );
              }}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-800"
            >
              Cerrar instrumento
            </button>
          )}
          {esBorrador && (
            <button
              type="button"
              onClick={() => {
                void ejecutar(
                  async () => {
                    const r = await cliente.from('instrumentos').delete().eq('id', instrumento.id);
                    return { error: r.error };
                  },
                  'Borrador eliminado.',
                ).then(() => onVolver());
              }}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              Eliminar borrador
            </button>
          )}
        </div>
      </div>

      {error !== null && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </div>
      )}
      {mensaje !== null && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {mensaje}
        </div>
      )}

      {/* 1. Cabecera, símbolos Motor A y ciclo de vida (Publicar / Duplicar / Reabrir) */}
      <EditorInstrumentoPage
        key={`${instrumento.id}-${instrumento.estado}-${instrumento.versionEstructura}`}
        instrumento={instrumento}
        valoresItem={config.tipoMotor === 'ITEMS' ? config.valores : []}
        onGuardar={manejarGuardarCabeceraMotorA}
        onPublicar={(id) => {
          void ejecutar(
            () => cliente.rpc('publicar_instrumento', { p_instrumento_id: id }),
            'Instrumento PUBLICADO. Se generaron automáticamente las evaluaciones para las aulas de los grados seleccionados.',
          );
        }}
        onDuplicarVersion={(id) => {
          void (async () => {
            setError(null);
            setMensaje(null);
            const r = await cliente.rpc('duplicar_instrumento', { p_instrumento_id: id });
            if (r.error !== null) {
              setError(r.error.message);
              return;
            }
            const nuevoId = typeof r.data === 'string' ? (r.data as InstrumentoId) : undefined;
            setMensaje('Nueva versión en BORRADOR creada a partir del instrumento.');
            await onRecargar(nuevoId);
          })();
        }}
        onReabrir={(id, motivo) => {
          void ejecutar(
            () =>
              cliente.rpc('reabrir_instrumento', {
                p_instrumento_id: id,
                p_motivo: motivo,
              }),
            'Instrumento reabierto y registrado en auditoría.',
          );
        }}
      />

      {/* Umbral crítico para Motor B (editable incluso publicado) */}
      {config.tipoMotor === 'RUBRICA_CRITERIOS' && (
        <section className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <label className="text-sm font-medium text-slate-800">
            Umbral de criterio crítico (% logro normalizado)
            <input
              aria-label="Umbral crítico rúbrica"
              type="number"
              step="0.01"
              value={umbralRubricaTexto}
              onChange={(e) => setUmbralRubricaTexto(e.target.value)}
              className="ml-2 w-24 rounded border px-2 py-1 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={manejarGuardarUmbralRubrica}
            className="rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white"
          >
            Guardar umbral
          </button>
        </section>
      )}

      {/* 2. Grados aplicables (instrumentos_grados) */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold text-slate-900">1. Grados donde aplica este instrumento</h2>
          <p className="text-xs text-slate-600">
            Al publicar el instrumento, se habilitará automáticamente en todas las secciones activas de los grados marcados.
          </p>
        </div>
        {gradosNivel.length === 0 ? (
          <p className="text-sm text-amber-800">
            No hay grados creados para este nivel educativo. Créelos primero en Catálogos.
          </p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {gradosNivel.map((g) => {
              const marcado = instrumento.gradosIds.includes(g.id);
              return (
                <label
                  key={g.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                >
                  <input
                    type="checkbox"
                    disabled={!esBorrador}
                    checked={marcado}
                    onChange={(e) => manejarToggleGrado(g.id, e.target.checked)}
                  />
                  <span>{g.nombre}</span>
                </label>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Escala literal de Rúbrica (solo Motor B) */}
      {config.tipoMotor === 'RUBRICA_CRITERIOS' && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-slate-900">2. Escala literal y pesos de la rúbrica</h2>
              <p className="text-xs text-slate-600">
                Defina al menos 2 letras con pesos numéricos distintos (ej. C=1, B=2, A=3, AD=4).
              </p>
            </div>
            {esBorrador && (
              <button
                type="button"
                onClick={manejarSembrarRubricaCneb4}
                className="rounded border border-teal-700 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-50"
              >
                Cargar escala CNEB (C=1, B=2, A=3, AD=4)
              </button>
            )}
          </div>

          {esBorrador && (
            <form onSubmit={manejarCrearValorRubrica} className="flex flex-wrap gap-2">
              <input
                aria-label="Código literal"
                value={rubCodigo}
                onChange={(e) => setRubCodigo(e.target.value)}
                placeholder="Letra (ej. C)"
                className="w-24 rounded border px-2 py-1.5 text-sm"
              />
              <input
                aria-label="Etiqueta literal"
                value={rubEtiqueta}
                onChange={(e) => setRubEtiqueta(e.target.value)}
                placeholder="Etiqueta (ej. En inicio)"
                className="flex-1 rounded border px-2 py-1.5 text-sm"
              />
              <input
                aria-label="Peso literal"
                type="number"
                step="0.01"
                value={rubPesoTexto}
                onChange={(e) => setRubPesoTexto(e.target.value)}
                placeholder="Peso"
                className="w-24 rounded border px-2 py-1.5 text-sm"
              />
              <input
                aria-label="Color literal"
                type="color"
                value={rubColor}
                onChange={(e) => setRubColor(e.target.value)}
                className="h-9 w-12 rounded border p-0.5"
              />
              <button
                type="submit"
                className="rounded bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white"
              >
                Agregar letra
              </button>
            </form>
          )}

          <ul className="divide-y text-sm">
            {config.valores.map((v) => (
              <li key={v.id} className="flex items-center justify-between py-2">
                <span className="flex items-center gap-2">
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ backgroundColor: v.color }}
                  />
                  <strong>{v.codigo}</strong> — {v.etiqueta} (peso {formatearCent(v.pesoCent)})
                </span>
                {esBorrador && (
                  <button
                    type="button"
                    onClick={() => {
                      void ejecutar(
                        async () => {
                          const r = await cliente.from('valores_rubrica').delete().eq('id', v.id);
                          return { error: r.error };
                        },
                        `Letra "${v.codigo}" eliminada.`,
                      );
                    }}
                    className="text-xs font-medium text-red-700 hover:underline"
                  >
                    Quitar
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 4. Agrupadores planos (Competencias / Tipos de texto / Capacidades) */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold text-slate-900">
            Agrupadores pedagógicos (Competencias / Tipos de texto / Capacidades)
          </h2>
          <p className="text-xs text-slate-600">
            Opcional: agrupe las preguntas o criterios para mostrar encabezados y subtotales en el mapa de calor.
          </p>
        </div>

        {esBorrador && (
          <form onSubmit={manejarCrearAgrupador} className="flex flex-wrap gap-2">
            <input
              aria-label="Tipo de agrupador"
              value={tipoAgrupador}
              onChange={(e) => setTipoAgrupador(e.target.value)}
              placeholder="COMPETENCIA / CAPACIDAD"
              className="w-44 rounded border px-2 py-1.5 text-sm"
            />
            <input
              aria-label="Nombre del agrupador"
              value={nombreAgrupador}
              onChange={(e) => setNombreAgrupador(e.target.value)}
              placeholder="Ej. Resuelve problemas de cantidad"
              className="flex-1 rounded border px-2 py-1.5 text-sm"
            />
            <button
              type="submit"
              className="rounded bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white"
            >
              Agregar agrupador
            </button>
          </form>
        )}

        {config.agrupadores.length > 0 && (
          <ul className="divide-y text-sm">
            {config.agrupadores.map((ag) => (
              <li key={ag.id} className="flex items-center justify-between py-1.5">
                <span>
                  <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-700">
                    {ag.tipo}
                  </span>
                  {ag.nombre}
                </span>
                {esBorrador && (
                  <button
                    type="button"
                    onClick={() => {
                      void ejecutar(
                        async () => {
                          const r = await cliente.from('agrupadores').delete().eq('id', ag.id);
                          return { error: r.error };
                        },
                        'Agrupador eliminado.',
                      );
                    }}
                    className="text-xs font-medium text-red-700 hover:underline"
                  >
                    Quitar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 5. Preguntas / Criterios (items_criterios) */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-semibold text-slate-900">
            {instrumento.tipoMotor === 'ITEMS'
              ? `Preguntas del instrumento (${itemsActuales.length})`
              : `Criterios de evaluación (${itemsActuales.length})`}
          </h2>
        </div>

        {esBorrador && (
          <form onSubmit={manejarCrearItemCriterio} className="flex flex-wrap gap-2">
            <input
              aria-label="Código de pregunta o criterio"
              value={codigoItem}
              onChange={(e) => setCodigoItem(e.target.value)}
              placeholder={prefijoDefecto}
              className="w-24 rounded border px-2 py-1.5 text-sm"
            />
            <input
              aria-label="Descripción de pregunta o criterio"
              value={descripcionItem}
              onChange={(e) => setDescripcionItem(e.target.value)}
              placeholder="Desempeño o indicador evaluado"
              className="min-w-52 flex-1 rounded border px-2 py-1.5 text-sm"
            />
            <select
              aria-label="Agrupador asociado"
              value={agrupadorItemId}
              onChange={(e) => setAgrupadorItemId(e.target.value as AgrupadorId | '')}
              className="rounded border px-2 py-1.5 text-sm"
            >
              <option value="">Sin agrupador</option>
              {config.agrupadores.map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.nombre}
                </option>
              ))}
            </select>
            {instrumento.tipoMotor === 'ITEMS' && (
              <input
                aria-label="Puntaje máximo"
                type="number"
                step="0.01"
                value={puntajeMaxTexto}
                onChange={(e) => setPuntajeMaxTexto(e.target.value)}
                title="Puntaje máximo de la pregunta"
                className="w-24 rounded border px-2 py-1.5 text-sm"
              />
            )}
            <button
              type="submit"
              className="rounded bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white"
            >
              Agregar {instrumento.tipoMotor === 'ITEMS' ? 'pregunta' : 'criterio'}
            </button>
          </form>
        )}

        {itemsActuales.length === 0 ? (
          <p className="text-sm text-slate-500">
            Agregue al menos una {instrumento.tipoMotor === 'ITEMS' ? 'pregunta' : 'criterio'} antes de configurar la escala y publicar.
          </p>
        ) : (
          <ul className="divide-y text-sm">
            {itemsActuales.map((it) => {
              const nombreAgr =
                it.agrupadorId === null
                  ? null
                  : config.agrupadores.find((a) => a.id === it.agrupadorId)?.nombre ?? null;
              return (
                <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <span className="mr-2 font-mono font-bold text-slate-900">{it.codigo}</span>
                    <span className="text-slate-800">{it.descripcion}</span>
                    {nombreAgr !== null && (
                      <span className="ml-2 rounded bg-teal-50 px-1.5 py-0.5 text-xs text-teal-800">
                        {nombreAgr}
                      </span>
                    )}
                    {'puntajeMaximoCent' in it && typeof it.puntajeMaximoCent === 'number' && (
                      <span className="ml-2 text-xs text-slate-500">
                        (máx. {formatearCent(it.puntajeMaximoCent)} pt)
                      </span>
                    )}
                  </div>
                  {esBorrador && (
                    <button
                      type="button"
                      onClick={() => {
                        void ejecutar(
                          async () => {
                            const r = await cliente.from('items_criterios').delete().eq('id', it.id);
                            return { error: r.error };
                          },
                          `${it.codigo} eliminado.`,
                        );
                      }}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Quitar
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 6. Escala de Niveles de Logro con plantillas editables MINEDU */}
      {dominioValido === null ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Para habilitar la escala de niveles de logro, agregue primero{' '}
          {instrumento.tipoMotor === 'ITEMS'
            ? 'al menos una pregunta con puntaje mayor que 0.'
            : 'al menos 2 letras con pesos distintos en la rúbrica.'}
        </section>
      ) : (
        <div className="space-y-2">
          {escalaActual?.invalida === true && (
            <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              El puntaje total o dominio cambió al modificar preguntas/pesos. Ajuste o cargue una plantilla y pulse{' '}
              <strong>Guardar escala</strong> antes de publicar.
            </div>
          )}
          <EditorEscala
            key={claveEditorEscala}
            dominio={dominioValido}
            nivelesIniciales={nivelesParaEditor}
            plantillas={plantillasCompatibles}
            soloLectura={false}
            onGuardar={(nivs) => {
              const normalizados = nivs.map((n, idx) => ({
                ...n,
                orden: idx + 1,
                limiteInferiorCent: aCent(Number(formatearCent(n.limiteInferiorCent))),
                limiteSuperiorCent: aCent(Number(formatearCent(n.limiteSuperiorCent))),
              }));
              manejarGuardarEscala(normalizados);
            }}
          />
        </div>
      )}
    </div>
  );
}
