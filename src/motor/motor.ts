import type {
  ClaveCelda,
  ConfiguracionInstrumento,
  DominioEscalaCent,
  EstadisticaItem,
  Result,
  ResultadoEstudiante,
  ValorCelda,
} from '../dominio';
import type { EstudianteCalculo } from './motorItems';

/**
 * Interfaz común del motor analítico puro para Motor A (Ítems) y Motor B (Rúbrica).
 */
export interface MotorAnalitico<C extends ConfiguracionInstrumento, E> {
  dominio(config: C): Result<DominioEscalaCent, E>;
  calcularEstudiante(
    estudiante: EstudianteCalculo,
    celdas: ReadonlyMap<ClaveCelda, ValorCelda>,
    config: C,
  ): Result<ResultadoEstudiante, E>;
  calcularItems(
    estudiantes: ReadonlyArray<EstudianteCalculo>,
    celdas: ReadonlyMap<ClaveCelda, ValorCelda>,
    config: C,
  ): Result<ReadonlyArray<EstadisticaItem>, E>;
}
