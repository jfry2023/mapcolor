import type { EscalaId, InstitucionId, InstrumentoId, NivelLogroId } from './ids';
import type { TipoMotor } from './instrumento';

export interface NivelLogro {
  readonly id: NivelLogroId;
  readonly escalaId: EscalaId;
  readonly orden: number;
  readonly nombre: string;
  readonly abreviatura: string;
  readonly color: string;
  readonly limiteInferiorCent: number;
  readonly limiteSuperiorCent: number;
}

export interface EscalaLogro {
  readonly id: EscalaId;
  readonly institucionId: InstitucionId;
  readonly instrumentoId: InstrumentoId | null;
  readonly nombre: string;
  readonly tipoMotor: TipoMotor;
  readonly esPlantilla: boolean;
  readonly invalida: boolean;
  readonly niveles: ReadonlyArray<NivelLogro>;
}

export interface DominioEscalaCent {
  readonly minCent: number;
  readonly maxCent: number;
}

export type ErrorValidacionRango =
  | { readonly codigo: 'CANTIDAD_NIVELES_INSUFICIENTE' }
  | { readonly codigo: 'DOMINIO_DEGENERADO'; readonly minCent: number; readonly maxCent: number }
  | { readonly codigo: 'MIN_MAYOR_IGUAL_MAX'; readonly nivelId: NivelLogroId }
  | { readonly codigo: 'FUERA_DE_DOMINIO'; readonly nivelId: NivelLogroId }
  | { readonly codigo: 'HUECO_INICIAL'; readonly esperadoCent: number; readonly actualCent: number }
  | { readonly codigo: 'HUECO_FINAL'; readonly actualCent: number; readonly esperadoCent: number }
  | {
      readonly codigo: 'NIVELES_DESORDENADOS';
      readonly nivelAnteriorId: NivelLogroId;
      readonly nivelSiguienteId: NivelLogroId;
    }
  | {
      readonly codigo: 'RANGOS_SOLAPADOS';
      readonly nivelAnteriorId: NivelLogroId;
      readonly nivelSiguienteId: NivelLogroId;
    }
  | {
      readonly codigo: 'HUECO_ENTRE_NIVELES';
      readonly desdeCent: number;
      readonly hastaCent: number;
    };
