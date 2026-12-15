import { useState, type FormEvent } from 'react';
import type {
  AreaCurricular,
  AreaId,
  AsignacionDocenteAula,
  Aula,
  AulaId,
  PerfilUsuario,
  RolUsuario,
  UsuarioId,
} from '../../../dominio';

export interface PropsUsuariosPage {
  readonly aulas: ReadonlyArray<Aula>;
  readonly areas: ReadonlyArray<AreaCurricular>;
  readonly docentes: ReadonlyArray<PerfilUsuario>;
  readonly asignaciones: ReadonlyArray<AsignacionDocenteAula>;
  readonly onInvitarUsuario: (entrada: { readonly email: string; readonly rol: RolUsuario }) => void;
  readonly onAsignarDocente: (entrada: {
    readonly aulaId: AulaId;
    readonly docenteId: UsuarioId;
    readonly areaId: AreaId | null;
  }) => void;
  readonly onRetirarAsignacion: (asignacionId: string) => void;
}

/**
 * Pantalla ADMIN de invitación de usuarios y asignación docente–aula (general o por área, RF-2.3, RF-2.7).
 */
export function UsuariosPage({
  aulas,
  areas,
  docentes,
  asignaciones,
  onInvitarUsuario,
  onAsignarDocente,
  onRetirarAsignacion,
}: PropsUsuariosPage): JSX.Element {
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<RolUsuario>('DOCENTE');
  const [aulaId, setAulaId] = useState<AulaId | ''>(aulas[0]?.id ?? '');
  const [docenteId, setDocenteId] = useState<UsuarioId | ''>(docentes[0]?.id ?? '');
  const [areaId, setAreaId] = useState<AreaId | ''>('');

  const manejarInvitar = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const limpio = email.trim();
    if (limpio.length === 0) return;
    onInvitarUsuario({ email: limpio, rol });
    setEmail('');
  };

  const manejarAsignar = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (aulaId === '' || docenteId === '') return;
    onAsignarDocente({
      aulaId,
      docenteId,
      areaId: areaId === '' ? null : areaId,
    });
  };

  return (
    <section className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Usuarios y asignaciones</h1>

      <form onSubmit={manejarInvitar} className="flex flex-wrap gap-2 rounded-xl border bg-white p-4">
        <input
          aria-label="Correo del usuario"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="docente@colegio.edu.pe"
          className="rounded border px-2 py-1.5 text-sm"
        />
        <select
          aria-label="Rol del usuario"
          value={rol}
          onChange={(e) => setRol(e.target.value as RolUsuario)}
          className="rounded border px-2 py-1.5 text-sm"
        >
          <option value="DOCENTE">DOCENTE</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <button
          type="submit"
          className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white"
        >
          Enviar invitación
        </button>
      </form>

      <form onSubmit={manejarAsignar} className="space-y-3 rounded-xl border bg-white p-4">
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Docente"
            value={docenteId}
            onChange={(e) => setDocenteId(e.target.value as UsuarioId)}
            className="rounded border px-2 py-1.5 text-sm"
          >
            {docentes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.apellidos}, {d.nombres}
              </option>
            ))}
          </select>
          <select
            aria-label="Aula"
            value={aulaId}
            onChange={(e) => setAulaId(e.target.value as AulaId)}
            className="rounded border px-2 py-1.5 text-sm"
          >
            {aulas.map((a) => (
              <option key={a.id} value={a.id}>
                Sección {a.seccion}
              </option>
            ))}
          </select>
          <select
            aria-label="Área (opcional)"
            value={areaId}
            onChange={(e) => setAreaId(e.target.value as AreaId | '')}
            className="rounded border px-2 py-1.5 text-sm"
          >
            <option value="">Todas las áreas (general)</option>
            {areas.map((ar) => (
              <option key={ar.id} value={ar.id}>
                {ar.nombre}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white"
          >
            Asignar docente
          </button>
        </div>

        <ul className="divide-y text-sm">
          {asignaciones.map((asig) => (
            <li key={asig.id} className="flex items-center justify-between py-2">
              <span>
                Docente {asig.docenteId} → Aula {asig.aulaId}{' '}
                {asig.areaId === null ? '(General)' : `(Área ${asig.areaId})`}
              </span>
              <button
                type="button"
                onClick={() => onRetirarAsignacion(asig.id)}
                className="text-xs font-medium text-red-700 hover:underline"
              >
                Quitar asignación
              </button>
            </li>
          ))}
        </ul>
      </form>
    </section>
  );
}
