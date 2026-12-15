import type {
  DistribucionNivelAula,
  EstadisticaItem,
  NivelLogro,
  NivelLogroId,
  ResultadoEstudiante,
  ResumenAula,
} from '../dominio';
import { divRedondeada } from './decimal';

/**
 * Calcula el resumen porcentual del aula excluyendo SIN_EVALUAR, INCOMPLETO y RETIRADO
 * del denominador de distribución de niveles (RF-5.7, RF-6.7, RF-7.2, CL-9).
 */
export function calcularResumenAula(
  porEstudiante: ReadonlyArray<ResultadoEstudiante>,
  porItem: ReadonlyArray<EstadisticaItem>,
  niveles: ReadonlyArray<NivelLogro>,
): ResumenAula {
  let totalActivos = 0;
  let completos = 0;
  let incompletos = 0;
  let sinEvaluar = 0;
  let retirados = 0;

  const conteoPorNivel = new Map<NivelLogroId, number>();

  for (const r of porEstudiante) {
    switch (r.estado) {
      case 'RETIRADO':
        retirados += 1;
        break;
      case 'SIN_EVALUAR':
        totalActivos += 1;
        sinEvaluar += 1;
        break;
      case 'INCOMPLETO':
        totalActivos += 1;
        incompletos += 1;
        break;
      case 'COMPLETO':
        totalActivos += 1;
        completos += 1;
        if (r.nivel !== null) {
          conteoPorNivel.set(r.nivel.id, (conteoPorNivel.get(r.nivel.id) ?? 0) + 1);
        }
        break;
    }
  }

  const nivelesOrdenados = [...niveles].sort((a, b) => a.orden - b.orden);
  const sinDatos = completos === 0;

  const distribucionNiveles: DistribucionNivelAula[] = nivelesOrdenados.map((nivel) => {
    const cantidad = conteoPorNivel.get(nivel.id) ?? 0;
    const porcentajeCent = sinDatos ? null : divRedondeada(cantidad * 10000, completos);
    return {
      nivelId: nivel.id,
      nombre: nivel.nombre,
      abreviatura: nivel.abreviatura,
      color: nivel.color,
      cantidad,
      porcentajeCent,
    };
  });

  const itemsCriticosIds = porItem
    .filter((item) => item.critico)
    .map((item) => item.itemCriterioId);

  return {
    totalActivos,
    completos,
    incompletos,
    sinEvaluar,
    retirados,
    sinDatos,
    distribucionNiveles,
    itemsCriticosIds,
  };
}
