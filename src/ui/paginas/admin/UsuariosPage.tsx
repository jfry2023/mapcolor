import { useEffect, useState, type FormEvent } from 'react';
import type {
  AreaCurricular,
  AreaId,
  AsignacionDocenteAula,
  Aula,
  AulaId,
  Membresia,
  PerfilUsuario,
  RolUsuario,
  UsuarioId,
} from '../../../dominio';

export interface EntradaInvitacionUi {
  readonly email: string;
  readonly rol: RolUsuario;
  readonly nombres?: string;
  readonly apellidos?: string;
  readonly passwordTemporal?: string;
}

export interface PropsUsuariosPage {
  readonly aulas: ReadonlyArray<Aula>;
  readonly areas: ReadonlyArray<AreaCurricular>;
  readonly docentes: ReadonlyArray<PerfilUsuario>;
  readonly asignaciones: ReadonlyArray<AsignacionDocenteAula>;
  readonly membresias?: ReadonlyArray<Membresia>;
  readonly etiquetasAulaPorId?: ReadonlyMap<AulaId, string>;
  readonly onInvitarUsuario: (entrada: EntradaInvitacionUi) => void;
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
  membresias = [],
  etiquetasAulaPorId,
  onInvitarUsuario,
  onAsignarDocente,
  onRetirarAsignacion,
}: PropsUsuariosPage): JSX.Element {
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<RolUsuario>('DOCENTE');
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [passwordTemporal, setPasswordTemporal] = useState('');
  const [aulaId, setAulaId] = useState<AulaId | ''>(aulas[0]?.id ?? '');
  const [docenteId, setDocenteId] = useState<UsuarioId | ''>(docentes[0]?.id ?? '');
  const [areaId, setAreaId] = useState<AreaId | ''>('');

  useEffect(() => {
    if (aulaId === '' && aulas[0] !== undefined) {
      setAulaId(aulas[0].id);
    }
  }, [aulas, aulaId]);

  useEffect(() => {
    if (docenteId === '' && docentes[0] !== undefined) {
      setDocenteId(docentes[0].id);
    }
  }, [docentes, docenteId]);

  const manejarInvitar = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const limpio = email.trim();
    if (limpio.length === 0) return;
    const payload: EntradaInvitacionUi = {
      email: limpio,
      rol,
      ...(nombres.trim().length > 0 ? { nombres: nombres.trim() } : {}),
      ...(apellidos.trim().length > 0 ? { apellidos: apellidos.trim() } : {}),
      ...(passwordTemporal.trim().length > 0 ? { passwordTemporal: passwordTemporal.trim() } : {}),
    };
    onInvitarUsuario(payload);
    setEmail('');
    setNombres('');
    setApellidos('');
    setPasswordTemporal('');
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

      <form onSubmit={manejarInvitar} className="space-y-3 rounded-xl border bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Invitar o dar de alta usuario</h2>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="Correo del usuario"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="docente@colegio.edu.pe"
            className="rounded border px-2 py-1.5 text-sm"
          />
          <input
            aria-label="Nombres del usuario (opcional)"
            value={nombres}
            onChange={(e) => setNombres(e.target.value)}
            placeholder="Nombres (opcional)"
            className="rounded border px-2 py-1.5 text-sm"
          />
          <input
            aria-label="Apellidos del usuario (opcional)"
            value={apellidos}
            onChange={(e) => setApellidos(e.target.value)}
            placeholder="Apellidos (opcional)"
            className="rounded border px-2 py-1.5 text-sm"
          />
          <input
            aria-label="Contraseña inicial opcional (mín. 8 caracteres)"
            type="password"
            value={passwordTemporal}
            onChange={(e) => setPasswordTemporal(e.target.value)}
            placeholder="Clave inicial (opcional)"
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
        </div>
        <p className="text-xs text-slate-500">
          Si deja la clave en blanco se envía invitación por correo (membresía PENDIENTE). Si define una clave inicial de 8+ caracteres, la cuenta queda ACTIVA de inmediato para asignarle aulas.
        </p>

        {membresias.length > 0 && (
          <ul className="divide-y border-t pt-2 text-xs text-slate-700">
            {membresias.map((m) => {
              const perfil = docentes.find((d) => d.id === m.usuarioId);
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between py-1.5">
                  <span>
                    {perfil !== undefined
                      ? `${perfil.apellidos}, ${perfil.nombres} (${perfil.email})`
                      : m.usuarioId}
                  </span>
                  <span className="font-mono">
                    {m.rol} · {m.estado}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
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
                {etiquetasAulaPorId?.get(a.id) ?? `Sección ${a.seccion}`}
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
          {asignaciones.map((asig) => {
            const doc = docentes.find((d) => d.id === asig.docenteId);
            const etqAula =
              etiquetasAulaPorId?.get(asig.aulaId) ??
              `Sección ${aulas.find((a) => a.id === asig.aulaId)?.seccion ?? asig.aulaId}`;
            const nomArea =
              asig.areaId === null
                ? '(General)'
                : `(${areas.find((ar) => ar.id === asig.areaId)?.nombre ?? asig.areaId})`;
            return (
              <li key={asig.id} className="flex items-center justify-between py-2">
                <span>
                  {doc !== undefined ? `${doc.apellidos}, ${doc.nombres}` : `Docente ${asig.docenteId}`} → {etqAula}{' '}
                  {nomArea}
                </span>
                <button
                  type="button"
                  onClick={() => onRetirarAsignacion(asig.id)}
                  className="text-xs font-medium text-red-700 hover:underline"
                >
                  Quitar asignación
                </button>
              </li>
            );
          })}
        </ul>
      </form>
    </section>
  );
}
