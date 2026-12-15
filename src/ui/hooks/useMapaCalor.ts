import { useMemo } from 'react';
import type {
  ClaveCelda,
  ConfiguracionInstrumento,
  EstadoInstrumento,
  ResultadoMapaCalor,
  RolUsuario,
  ValorCelda,
} from '../../dominio';
import { calcularMapaCalor, type EstudianteCalculo } from '../../motor';

/**
 * Determina si el mapa de calor debe operar estrictamente en solo lectura:
 * - Rol ADMIN siempre es solo lectura (RF-7.7).
 * - Instrumento en CERRADO o BORRADOR no admite registro de respuestas (RF-7.8).
 */
export function esSoloLecturaMapaCalor(
  rol: RolUsuario,
  estadoInstrumento: EstadoInstrumento,
): boolean {
  return rol === 'ADMIN' || estadoInstrumento !== 'PUBLICADO';
}

export function useMapaCalor(
  config: ConfiguracionInstrumento,
  estudiantes: ReadonlyArray<EstudianteCalculo>,
  celdas: ReadonlyMap<ClaveCelda, ValorCelda>,
): ResultadoMapaCalor | null {
  return useMemo(() => {
    const res = calcularMapaCalor({ config, estudiantes, celdas });
    return res.ok ? res.valor : null;
  }, [config, estudiantes, celdas]);
}
