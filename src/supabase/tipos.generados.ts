/**
 * Tipos generados/estructurales mínimos para el esquema PostgreSQL de Mapcolor en Supabase.
 * Mantener alineado con supabase/migrations/0001..0007.sql (RNF-1).
 */

export type JsonValor =
  | string
  | number
  | boolean
  | null
  | { readonly [clave: string]: JsonValor | undefined }
  | ReadonlyArray<JsonValor>;

export interface FilaMutacionRpc {
  readonly client_mutation_id: string;
  readonly estado:
    | 'APLICADA'
    | 'DUPLICADA'
    | 'DESCARTADA_LWW'
    | 'RELOJ_ADELANTADO'
    | 'RECHAZADA';
  readonly motivo?: 'SIN_ASIGNACION' | 'INSTRUMENTO_CERRADO' | 'ESTUDIANTE_INVALIDO' | 'VALOR_INVALIDO';
}

export interface Database {
  public: {
    Tables: {
      respuestas_estudiantes: {
        Row: {
          institucion_id: string;
          evaluacion_aula_id: string;
          matricula_id: string;
          item_criterio_id: string;
          valor_item: 'CORRECTA' | 'PARCIAL' | 'INCORRECTA' | 'OMITIDA' | null;
          valor_rubrica_id: string | null;
          client_mutation_id: string;
          client_updated_at: string;
          actualizado_en: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      aplicar_mutaciones: {
        Args: {
          p_lote: JsonValor;
        };
        Returns: FilaMutacionRpc[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
