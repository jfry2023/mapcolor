import { useState, type FormEvent } from 'react';
import type {
  Aula,
  AulaId,
  Grado,
  GradoId,
  Matricula,
  MatriculaId,
  Periodo,
  PeriodoId,
} from '../../../dominio';

export interface MatriculaConEstudiante {
  readonly matricula: Matricula;
  readonly apellidos: string;
  readonly nombres: string;
  readonly codigo: string | null;
}

export interface PropsAulasMatriculasPage {
  readonly periodos: ReadonlyArray<Periodo>;
  readonly grados: ReadonlyArray<Grado>;
  readonly aulas: ReadonlyArray<Aula>;
  readonly matriculas: ReadonlyArray<MatriculaConEstudiante>;
  readonly onCrearAula: (entrada: {
    readonly periodoId: PeriodoId;
    readonly gradoId: GradoId;
    readonly seccion: string;
  }) => void;
  readonly onMatricular: (entrada: {
    readonly aulaId: AulaId;
    readonly apellidos: string;
    readonly nombres: string;
    readonly codigo: string | null;
  }) => void;
  readonly onRetirarMatricula: (matriculaId: MatriculaId) => void;
}

/**
 * Pantalla ADMIN de Aulas y Matrículas con prevención de aulas duplicadas (RF-2.4),
 * código de estudiante opcional (CL-35) y estado RETIRADO (RF-2.5).
 */
export function AulasMatriculasPage({
  periodos,
  grados,
  aulas,
  matriculas,
  onCrearAula,
  onMatricular,
  onRetirarMatricula,
}: PropsAulasMatriculasPage): JSX.Element {
  const [periodoId, setPeriodoId] = useState<PeriodoId | ''>(periodos[0]?.id ?? '');
  const [gradoId, setGradoId] = useState<GradoId | ''>(grados[0]?.id ?? '');
  const [seccion, setSeccion] = useState('');
  const [errorAula, setErrorAula] = useState<string | null>(null);

  const [aulaSeleccionada, setAulaSeleccionada] = useState<AulaId | ''>(aulas[0]?.id ?? '');
  const [apellidos, setApellidos] = useState('');
  const [nombres, setNombres] = useState('');
  const [codigo, setCodigo] = useState('');

  const manejarCrearAula = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const seccionNorm = seccion.trim().toUpperCase();
    if (periodoId === '' || gradoId === '' || seccionNorm.length === 0) return;

    const duplicada = aulas.some(
      (a) =>
        a.periodoId === periodoId &&
        a.gradoId === gradoId &&
        a.seccion.trim().toUpperCase() === seccionNorm,
    );

    if (duplicada) {
      setErrorAula(`Ya existe un aula para esa combinación de periodo, grado y sección (${seccionNorm}).`);
      return;
    }

    setErrorAula(null);
    onCrearAula({ periodoId, gradoId, seccion: seccionNorm });
    setSeccion('');
  };

  const manejarMatricular = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (aulaSeleccionada === '' || apellidos.trim().length === 0 || nombres.trim().length === 0) {
      return;
    }
    const codigoLimpio = codigo.trim();
    onMatricular({
      aulaId: aulaSeleccionada,
      apellidos: apellidos.trim(),
      nombres: nombres.trim(),
      codigo: codigoLimpio.length === 0 ? null : codigoLimpio,
    });
    setApellidos('');
    setNombres('');
    setCodigo('');
  };

  return (
    <section className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Aulas y matrículas</h1>

      <form onSubmit={manejarCrearAula} className="space-y-3 rounded-xl border bg-white p-4">
        <h2 className="font-semibold text-slate-800">Nueva aula</h2>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Periodo"
            value={periodoId}
            onChange={(e) => setPeriodoId(e.target.value as PeriodoId)}
            className="rounded border px-2 py-1.5 text-sm"
          >
            {periodos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
          <select
            aria-label="Grado"
            value={gradoId}
            onChange={(e) => setGradoId(e.target.value as GradoId)}
            className="rounded border px-2 py-1.5 text-sm"
          >
            {grados.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
          <input
            aria-label="Sección"
            value={seccion}
            onChange={(e) => setSeccion(e.target.value)}
            placeholder="Ej. A"
            className="rounded border px-2 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white"
          >
            Crear aula
          </button>
        </div>
        {errorAula !== null && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {errorAula}
          </p>
        )}
      </form>

      <form onSubmit={manejarMatricular} className="space-y-3 rounded-xl border bg-white p-4">
        <h2 className="font-semibold text-slate-800">Matricular estudiante</h2>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Aula destino"
            value={aulaSeleccionada}
            onChange={(e) => setAulaSeleccionada(e.target.value as AulaId)}
            className="rounded border px-2 py-1.5 text-sm"
          >
            {aulas.map((a) => (
              <option key={a.id} value={a.id}>
                Sección {a.seccion}
              </option>
            ))}
          </select>
          <input
            aria-label="Apellidos"
            value={apellidos}
            onChange={(e) => setApellidos(e.target.value)}
            placeholder="Apellidos"
            className="rounded border px-2 py-1.5 text-sm"
          />
          <input
            aria-label="Nombres"
            value={nombres}
            onChange={(e) => setNombres(e.target.value)}
            placeholder="Nombres"
            className="rounded border px-2 py-1.5 text-sm"
          />
          <input
            aria-label="Código (opcional)"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Código opcional"
            className="rounded border px-2 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white"
          >
            Matricular estudiante
          </button>
        </div>

        <ul className="mt-3 divide-y text-sm">
          {matriculas.map((item) => (
            <li key={item.matricula.id} className="flex items-center justify-between py-2">
              <span>
                {item.matricula.ordenLista}. {item.apellidos}, {item.nombres}{' '}
                {item.codigo !== null ? `(${item.codigo})` : ''} — {item.matricula.estado}
              </span>
              {item.matricula.estado === 'ACTIVO' && (
                <button
                  type="button"
                  onClick={() => onRetirarMatricula(item.matricula.id)}
                  className="text-xs font-medium text-amber-700 hover:underline"
                >
                  Marcar retirado
                </button>
              )}
            </li>
          ))}
        </ul>
      </form>
    </section>
  );
}
