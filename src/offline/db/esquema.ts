import Dexie, { type EntityTable, type Table } from 'dexie';
import type {
  AulaId,
  CeldaRespuesta,
  ConfiguracionInstrumento,
  EvaluacionAulaId,
  InstitucionId,
  InstrumentoId,
  ItemCriterioId,
  MatriculaId,
  MotivoRechazoMutacion,
  MutacionId,
  UsuarioId,
  ValorCelda,
} from '../../dominio';

export interface RegistroMetaLocal {
  readonly clave: string;
  readonly valor: string;
}

export interface RegistroCatalogoLocal {
  readonly tipo: 'periodo' | 'nivel' | 'grado' | 'area' | 'aula';
  readonly id: string;
  readonly datosJson: string;
}

export interface RegistroInstrumentoLocal {
  readonly id: InstrumentoId;
  readonly areaId: string;
  readonly versionEstructura: number;
  readonly configuracion: ConfiguracionInstrumento;
}

export interface RegistroMatriculaLocal {
  readonly id: MatriculaId;
  readonly aulaId: AulaId;
  readonly ordenLista: number;
  readonly codigo: string | null;
  readonly nombreCompleto: string;
  readonly retirado: boolean;
}

export interface RegistroEvaluacionLocal {
  readonly id: EvaluacionAulaId;
  readonly aulaId: AulaId;
  readonly instrumentoId: InstrumentoId;
  readonly ultimoPullRespuestasEn: string | null;
}

export type EstadoOutbox = 'PENDIENTE' | 'EN_VUELO';

export interface RegistroOutboxLocal {
  readonly seq?: number;
  readonly clientMutationId: MutacionId;
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly matriculaId: MatriculaId;
  readonly itemCriterioId: ItemCriterioId;
  readonly valor: ValorCelda;
  readonly clientUpdatedAt: string;
  readonly dispositivoId: string;
  readonly usuarioId: UsuarioId;
  readonly estado: EstadoOutbox;
  readonly intentos: number;
  readonly proximoIntentoEnMs: number;
}

export interface RegistroRechazadaLocal {
  readonly clientMutationId: MutacionId;
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly matriculaId: MatriculaId;
  readonly itemCriterioId: ItemCriterioId;
  readonly valor: ValorCelda;
  readonly motivo: MotivoRechazoMutacion;
  readonly rechazadaEn: string;
}

export interface RegistroSesionLocal {
  readonly clave: 'activa';
  readonly usuarioId: UsuarioId;
  readonly institucionActivaId: InstitucionId | null;
  readonly actualizadoEn: string;
}

/**
 * Base IndexedDB aislada por (usuario_id, institucion_id) según plan.md §4.2 y CL-21.
 */
export class MapcolorDb extends Dexie {
  meta!: Table<RegistroMetaLocal, string>;
  catalogos!: Table<RegistroCatalogoLocal, [string, string]>;
  instrumentos!: Table<RegistroInstrumentoLocal, InstrumentoId>;
  matriculas!: Table<RegistroMatriculaLocal, MatriculaId>;
  evaluaciones!: Table<RegistroEvaluacionLocal, EvaluacionAulaId>;
  respuestas!: Table<CeldaRespuesta, [EvaluacionAulaId, MatriculaId, ItemCriterioId]>;
  outbox!: EntityTable<RegistroOutboxLocal, 'seq'>;
  rechazadas!: Table<RegistroRechazadaLocal, MutacionId>;

  constructor(nombreDb: string) {
    super(nombreDb);
    this.version(1).stores({
      meta: 'clave',
      catalogos: '[tipo+id], tipo',
      instrumentos: 'id, areaId',
      matriculas: 'id, aulaId, [aulaId+ordenLista]',
      evaluaciones: 'id, [aulaId+instrumentoId]',
      respuestas: '[evaluacionAulaId+matriculaId+itemCriterioId], evaluacionAulaId',
      outbox: '++seq, &clientMutationId, [evaluacionAulaId+matriculaId+itemCriterioId], estado',
      rechazadas: 'clientMutationId, evaluacionAulaId',
    });
  }
}

/**
 * Almacén liviano global de sesión activa (se limpia inmediatamente al cerrar sesión, CL-32).
 */
export class MapcolorSesionDb extends Dexie {
  sesion!: Table<RegistroSesionLocal, 'activa'>;

  constructor() {
    super('mapcolor_sesion_local');
    this.version(1).stores({
      sesion: 'clave',
    });
  }
}
