import type {
  AreaId,
  AulaId,
  EstudianteId,
  GradoId,
  InstitucionId,
  MatriculaId,
  NivelId,
  PeriodoId,
  UsuarioId,
} from './ids';

export const ROLES_USUARIO = ['ADMIN', 'DOCENTE'] as const;
export type RolUsuario = (typeof ROLES_USUARIO)[number];

export const ESTADOS_MEMBRESIA = ['PENDIENTE', 'ACTIVA', 'INACTIVA'] as const;
export type EstadoMembresia = (typeof ESTADOS_MEMBRESIA)[number];

export const ESTADOS_MATRICULA = ['ACTIVO', 'RETIRADO'] as const;
export type EstadoMatricula = (typeof ESTADOS_MATRICULA)[number];

export interface Institucion {
  readonly id: InstitucionId;
  readonly nombre: string;
  readonly codigoModular: string | null;
  readonly activo: boolean;
}

export interface PerfilUsuario {
  readonly id: UsuarioId;
  readonly email: string;
  readonly nombres: string;
  readonly apellidos: string;
}

export interface Membresia {
  readonly id: string;
  readonly institucionId: InstitucionId;
  readonly usuarioId: UsuarioId;
  readonly rol: RolUsuario;
  readonly estado: EstadoMembresia;
}

export interface Periodo {
  readonly id: PeriodoId;
  readonly institucionId: InstitucionId;
  readonly nombre: string;
  readonly archivado: boolean;
}

export interface NivelEducativo {
  readonly id: NivelId;
  readonly institucionId: InstitucionId;
  readonly nombre: string;
  readonly orden: number;
  readonly archivado: boolean;
}

export interface Grado {
  readonly id: GradoId;
  readonly institucionId: InstitucionId;
  readonly nivelId: NivelId;
  readonly nombre: string;
  readonly orden: number;
  readonly archivado: boolean;
}

export interface AreaCurricular {
  readonly id: AreaId;
  readonly institucionId: InstitucionId;
  readonly nombre: string;
  readonly archivado: boolean;
}

export interface Aula {
  readonly id: AulaId;
  readonly institucionId: InstitucionId;
  readonly periodoId: PeriodoId;
  readonly gradoId: GradoId;
  readonly seccion: string;
  readonly archivado: boolean;
}

export interface AsignacionDocenteAula {
  readonly id: string;
  readonly institucionId: InstitucionId;
  readonly aulaId: AulaId;
  readonly docenteId: UsuarioId;
  readonly areaId: AreaId | null;
}

export interface Estudiante {
  readonly id: EstudianteId;
  readonly institucionId: InstitucionId;
  readonly codigo: string | null;
  readonly apellidos: string;
  readonly nombres: string;
}

export interface Matricula {
  readonly id: MatriculaId;
  readonly institucionId: InstitucionId;
  readonly aulaId: AulaId;
  readonly estudianteId: EstudianteId;
  readonly ordenLista: number;
  readonly estado: EstadoMatricula;
  readonly fechaRetiro: string | null;
}
