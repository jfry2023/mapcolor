import { useMemo, useState } from 'react';
import type {
  InstrumentoId,
  InstrumentoResumen,
  ValorItemConfig,
} from '../../../dominio';
import { aCent, formatearCent } from '../../../motor';

export interface PropsEditorInstrumentoPage {
  readonly instrumento: InstrumentoResumen;
  readonly valoresItem: ReadonlyArray<ValorItemConfig>;
  readonly onGuardar: (datos: {
    readonly permiteParcial: boolean;
    readonly pesoParcialCent: number;
    readonly umbralCriticoCent: number;
    readonly valoresItem: ReadonlyArray<ValorItemConfig>;
  }) => void;
  readonly onPublicar: (instrumentoId: InstrumentoId) => void;
  readonly onDuplicarVersion: (instrumentoId: InstrumentoId) => void;
  readonly onReabrir: (instrumentoId: InstrumentoId, motivo: string) => void;
}

function validarValoresMotorA(valores: ReadonlyArray<ValorItemConfig>): ReadonlyArray<string> {
  const errores: string[] = [];
  const simbolos = new Set<string>();
  const aliases = new Set<string>();

  for (const v of valores) {
    const sim = v.simbolo.trim();
    const ali = v.aliasCaptura.trim().toUpperCase();
    if (sim.length === 0 || ali.length === 0 || v.etiqueta.trim().length === 0) {
      errores.push(`El valor ${v.valor} tiene etiqueta, símbolo o alias vacío.`);
      continue;
    }
    if (simbolos.has(sim)) {
      errores.push(`Símbolo duplicado: "${sim}".`);
    }
    simbolos.add(sim);

    if (aliases.has(ali)) {
      errores.push(`Alias de captura duplicado: "${ali}".`);
    }
    aliases.add(ali);
  }

  return errores;
}

/**
 * Editor ADMIN de instrumentos con bloqueo estructural post-publicación (CL-31),
 * validación de símbolos/alias sin duplicados (RF-3.10) y reapertura con motivo (CL-15).
 */
export function EditorInstrumentoPage({
  instrumento,
  valoresItem,
  onGuardar,
  onPublicar,
  onDuplicarVersion,
  onReabrir,
}: PropsEditorInstrumentoPage): JSX.Element {
  const estructuraBloqueada = instrumento.estado !== 'BORRADOR';

  const [permiteParcial, setPermiteParcial] = useState(instrumento.permiteParcial);
  const [pesoParcialTexto, setPesoParcialTexto] = useState(
    formatearCent(instrumento.pesoParcialCent),
  );
  const [umbralTexto, setUmbralTexto] = useState(
    formatearCent(instrumento.umbralCriticoCent),
  );
  const [valores, setValores] = useState<ReadonlyArray<ValorItemConfig>>(valoresItem);
  const [motivoReapertura, setMotivoReapertura] = useState('');

  const errores = useMemo(() => {
    const lista: string[] = [];
    const pesoNum = Number(pesoParcialTexto);
    if (!Number.isFinite(pesoNum) || pesoNum < 0 || pesoNum > 0.99) {
      lista.push('El peso parcial debe estar entre 0.00 y 0.99.');
    }
    const umbralNum = Number(umbralTexto);
    if (!Number.isFinite(umbralNum) || umbralNum <= 0 || umbralNum > 100) {
      lista.push('El umbral crítico debe ser mayor que 0 y hasta 100.');
    }
    if (instrumento.tipoMotor === 'ITEMS') {
      lista.push(...validarValoresMotorA(valores));
    }
    return lista;
  }, [pesoParcialTexto, umbralTexto, instrumento.tipoMotor, valores]);

  const actualizarAlias = (idx: number, nuevoAlias: string): void => {
    setValores((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, aliasCaptura: nuevoAlias } : v)),
    );
  };

  return (
    <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{instrumento.nombre}</h1>
          <p className="text-xs text-slate-600">
            Estado: {instrumento.estado} · Versión {instrumento.versionEstructura}
          </p>
        </div>
        {estructuraBloqueada && (
          <button
            type="button"
            onClick={() => onDuplicarVersion(instrumento.id)}
            className="rounded-lg border border-teal-700 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50"
          >
            Duplicar como nueva versión
          </button>
        )}
      </div>

      {instrumento.tipoMotor === 'ITEMS' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled={estructuraBloqueada}
                checked={permiteParcial}
                onChange={(e) => setPermiteParcial(e.target.checked)}
              />
              Permitir respuestas Parciales (●)
            </label>
            <label className="text-sm">
              Peso parcial
              <input
                aria-label="Peso parcial"
                type="number"
                step="0.01"
                disabled={estructuraBloqueada}
                value={pesoParcialTexto}
                onChange={(e) => setPesoParcialTexto(e.target.value)}
                className="ml-2 w-24 rounded border px-2 py-1"
              />
            </label>
            <label className="text-sm">
              Umbral crítico (%)
              <input
                aria-label="Umbral crítico"
                type="number"
                step="0.01"
                value={umbralTexto}
                onChange={(e) => setUmbralTexto(e.target.value)}
                className="ml-2 w-24 rounded border px-2 py-1"
              />
            </label>
          </div>

          <div className="space-y-2">
            {valores.map((v, idx) => (
              <div key={v.valor} className="flex items-center gap-3 text-sm">
                <span className="w-28 font-medium">{v.etiqueta}</span>
                <span className="w-8 text-center">{v.simbolo}</span>
                <input
                  aria-label={`Alias ${v.etiqueta}`}
                  disabled={estructuraBloqueada}
                  value={v.aliasCaptura}
                  onChange={(e) => actualizarAlias(idx, e.target.value)}
                  className="w-20 rounded border px-2 py-1"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {errores.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <ul className="list-disc pl-5">
            {errores.map((errMsg, idx) => (
              <li key={idx}>{errMsg}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {!estructuraBloqueada && (
          <>
            <button
              type="button"
              disabled={errores.length > 0}
              onClick={() =>
                onGuardar({
                  permiteParcial,
                  pesoParcialCent: aCent(Number(pesoParcialTexto)),
                  umbralCriticoCent: aCent(Number(umbralTexto)),
                  valoresItem: valores,
                })
              }
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
            >
              Guardar instrumento
            </button>
            <button
              type="button"
              disabled={errores.length > 0}
              onClick={() => onPublicar(instrumento.id)}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
            >
              Publicar instrumento
            </button>
          </>
        )}
      </div>

      {instrumento.estado === 'CERRADO' && (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <label className="block text-sm font-medium text-amber-900">
            Motivo de reapertura
            <input
              aria-label="Motivo de reapertura"
              value={motivoReapertura}
              onChange={(e) => setMotivoReapertura(e.target.value)}
              className="mt-1 w-full rounded border bg-white px-3 py-1.5 text-sm"
            />
          </label>
          <button
            type="button"
            disabled={motivoReapertura.trim().length === 0}
            onClick={() => onReabrir(instrumento.id, motivoReapertura.trim())}
            className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
          >
            Reabrir instrumento
          </button>
        </div>
      )}
    </section>
  );
}
