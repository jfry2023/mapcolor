import { err, ok, type Result } from './resultado';

declare const MARCA_ID: unique symbol;

export type IdMarcado<Etiqueta extends string> = string & {
  readonly [MARCA_ID]: Etiqueta;
};

export type ErrorId = 'ID_VACIO';

function fabricarId<Etiqueta extends string>(crudo: string): Result<IdMarcado<Etiqueta>, ErrorId> {
  const limpio = crudo.trim();
  if (limpio.length === 0) {
    return err('ID_VACIO');
  }
  return ok(limpio as IdMarcado<Etiqueta>);
}

export type InstitucionId = IdMarcado<'InstitucionId'>;
export type PeriodoId = IdMarcado<'PeriodoId'>;
export type NivelId = IdMarcado<'NivelId'>;
export type GradoId = IdMarcado<'GradoId'>;
export type AreaId = IdMarcado<'AreaId'>;
export type AulaId = IdMarcado<'AulaId'>;
export type UsuarioId = IdMarcado<'UsuarioId'>;
export type EstudianteId = IdMarcado<'EstudianteId'>;
export type MatriculaId = IdMarcado<'MatriculaId'>;
export type InstrumentoId = IdMarcado<'InstrumentoId'>;
export type AgrupadorId = IdMarcado<'AgrupadorId'>;
export type ItemCriterioId = IdMarcado<'ItemCriterioId'>;
export type ValorRubricaId = IdMarcado<'ValorRubricaId'>;
export type EscalaId = IdMarcado<'EscalaId'>;
export type NivelLogroId = IdMarcado<'NivelLogroId'>;
export type EvaluacionAulaId = IdMarcado<'EvaluacionAulaId'>;
export type MutacionId = IdMarcado<'MutacionId'>;
export type ClaveCelda = `${string}::${string}`;

export const crearInstitucionId = (id: string): Result<InstitucionId, ErrorId> => fabricarId(id);
export const crearPeriodoId = (id: string): Result<PeriodoId, ErrorId> => fabricarId(id);
export const crearNivelId = (id: string): Result<NivelId, ErrorId> => fabricarId(id);
export const crearGradoId = (id: string): Result<GradoId, ErrorId> => fabricarId(id);
export const crearAreaId = (id: string): Result<AreaId, ErrorId> => fabricarId(id);
export const crearAulaId = (id: string): Result<AulaId, ErrorId> => fabricarId(id);
export const crearUsuarioId = (id: string): Result<UsuarioId, ErrorId> => fabricarId(id);
export const crearEstudianteId = (id: string): Result<EstudianteId, ErrorId> => fabricarId(id);
export const crearMatriculaId = (id: string): Result<MatriculaId, ErrorId> => fabricarId(id);
export const crearInstrumentoId = (id: string): Result<InstrumentoId, ErrorId> => fabricarId(id);
export const crearAgrupadorId = (id: string): Result<AgrupadorId, ErrorId> => fabricarId(id);
export const crearItemCriterioId = (id: string): Result<ItemCriterioId, ErrorId> => fabricarId(id);
export const crearValorRubricaId = (id: string): Result<ValorRubricaId, ErrorId> => fabricarId(id);
export const crearEscalaId = (id: string): Result<EscalaId, ErrorId> => fabricarId(id);
export const crearNivelLogroId = (id: string): Result<NivelLogroId, ErrorId> => fabricarId(id);
export const crearEvaluacionAulaId = (id: string): Result<EvaluacionAulaId, ErrorId> =>
  fabricarId(id);
export const crearMutacionId = (id: string): Result<MutacionId, ErrorId> => fabricarId(id);

export function claveCelda(matriculaId: MatriculaId, itemCriterioId: ItemCriterioId): ClaveCelda {
  return `${matriculaId}::${itemCriterioId}`;
}
