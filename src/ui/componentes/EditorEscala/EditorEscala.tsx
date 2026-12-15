import { useMemo, useState } from 'react';
import type { DominioEscalaCent, ErrorValidacionRango, NivelLogro } from '../../../dominio';
import { aCent, formatearCent, validarRangos } from '../../../motor';

export interface PlantillaEscalaProp {
  readonly nombre: string;
  readonly niveles: ReadonlyArray<NivelLogro>;
}

export interface PropsEditorEscala {
  readonly dominio: DominioEscalaCent;
  readonly nivelesIniciales: ReadonlyArray<NivelLogro>;
  readonly plantillas?: ReadonlyArray<PlantillaEscalaProp>;
  readonly soloLectura?: boolean;
  readonly onGuardar: (niveles: ReadonlyArray<NivelLogro>) => void;
}

function describirErrorRango(e: ErrorValidacionRango): string {
  switch (e.codigo) {
    case 'CANTIDAD_NIVELES_INSUFICIENTE':
      return 'La escala debe tener al menos 2 niveles de logro.';
    case 'DOMINIO_DEGENERADO':
      return 'El dominio de la escala es degenerado (mínimo ≥ máximo).';
    case 'MIN_MAYOR_IGUAL_MAX':
      return `El nivel ${e.nivelId} tiene límite inferior mayor o igual al superior.`;
    case 'FUERA_DE_DOMINIO':
      return `El nivel ${e.nivelId} excede los límites del dominio del instrumento.`;
    case 'HUECO_INICIAL':
      return `Existe un hueco inicial: debe comenzar en ${formatearCent(e.esperadoCent)}.`;
    case 'HUECO_FINAL':
      return `Existe un hueco final: debe terminar en ${formatearCent(e.esperadoCent)}.`;
    case 'NIVELES_DESORDENADOS':
      return 'Los niveles tienen órdenes duplicados o desordenados.';
    case 'RANGOS_SOLAPADOS':
      return `Rangos solapados entre los niveles ${e.nivelAnteriorId} y ${e.nivelSiguienteId}.`;
    case 'HUECO_ENTRE_NIVELES':
      return `Existe un hueco sin cubrir entre ${formatearCent(e.desdeCent)} y ${formatearCent(e.hastaCent)}.`;
  }
}

/**
 * Editor de escalas de logro con notación MINEDU [mín, máx] / (mín, máx]
 * y validación en vivo contra validarRangos() del motor puro (RF-4.1..4.7, CL-1, CL-2).
 */
export function EditorEscala({
  dominio,
  nivelesIniciales,
  plantillas = [],
  soloLectura = false,
  onGuardar,
}: PropsEditorEscala): JSX.Element {
  const [niveles, setNiveles] = useState<ReadonlyArray<NivelLogro>>(nivelesIniciales);

  const validacion = useMemo(() => validarRangos(niveles, dominio), [niveles, dominio]);
  const errores = validacion.ok ? [] : validacion.error;

  const actualizarLimite = (
    idx: number,
    campo: 'limiteInferiorCent' | 'limiteSuperiorCent',
    valorTexto: string,
  ): void => {
    const numero = Number(valorTexto);
    if (!Number.isFinite(numero)) return;
    const cent = aCent(numero);
    setNiveles((prev) =>
      prev.map((n, i) => (i === idx ? { ...n, [campo]: cent } : n)),
    );
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-slate-900">
          Escala de logro (dominio [{formatearCent(dominio.minCent)}, {formatearCent(dominio.maxCent)}])
        </h2>
        {plantillas.length > 0 && !soloLectura && (
          <div className="flex gap-2">
            {plantillas.map((p) => (
              <button
                key={p.nombre}
                type="button"
                onClick={() => setNiveles(p.niveles)}
                className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
              >
                Cargar {p.nombre}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {niveles.map((nivel, idx) => {
          const notacion =
            idx === 0
              ? `[${formatearCent(nivel.limiteInferiorCent)}, ${formatearCent(nivel.limiteSuperiorCent)}]`
              : `(${formatearCent(nivel.limiteInferiorCent)}, ${formatearCent(nivel.limiteSuperiorCent)}]`;

          return (
            <div
              key={nivel.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-2 text-sm"
            >
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ backgroundColor: nivel.color }}
                aria-hidden="true"
              />
              <span className="w-24 font-medium text-slate-900">{nivel.nombre}</span>
              <span className="w-28 font-mono text-xs text-slate-600">{notacion}</span>
              <input
                aria-label={`Límite inferior ${nivel.nombre}`}
                type="number"
                step="0.01"
                disabled={soloLectura}
                value={Number(formatearCent(nivel.limiteInferiorCent))}
                onChange={(e) => actualizarLimite(idx, 'limiteInferiorCent', e.target.value)}
                className="w-24 rounded border px-2 py-1 text-sm"
              />
              <input
                aria-label={`Límite superior ${nivel.nombre}`}
                type="number"
                step="0.01"
                disabled={soloLectura}
                value={Number(formatearCent(nivel.limiteSuperiorCent))}
                onChange={(e) => actualizarLimite(idx, 'limiteSuperiorCent', e.target.value)}
                className="w-24 rounded border px-2 py-1 text-sm"
              />
            </div>
          );
        })}
      </div>

      {errores.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <ul className="list-disc pl-5">
            {errores.map((e, idx) => (
              <li key={`${e.codigo}-${idx}`}>{describirErrorRango(e)}</li>
            ))}
          </ul>
        </div>
      )}

      {!soloLectura && (
        <button
          type="button"
          disabled={!validacion.ok}
          onClick={() => onGuardar(niveles)}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          Guardar escala
        </button>
      )}
    </section>
  );
}
