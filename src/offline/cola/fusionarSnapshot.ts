import type {
  CeldaRespuesta,
  EvaluacionAulaId,
  ItemCriterioId,
  MatriculaId,
} from '../../dominio';

export function claveRespuestaTriple(
  evaluacionAulaId: EvaluacionAulaId,
  matriculaId: MatriculaId,
  itemCriterioId: ItemCriterioId,
): string {
  return `${evaluacionAulaId}::${matriculaId}::${itemCriterioId}`;
}

export interface ResultadoFusionSnapshot {
  readonly fusionadas: ReadonlyArray<CeldaRespuesta>;
  readonly actualizadas: ReadonlyArray<CeldaRespuesta>;
  readonly preservadasPorOutbox: number;
}

/**
 * Fusiona un snapshot remoto de respuestas con el estado local en IndexedDB,
 * preservando intacta cualquier celda que tenga mutaciones locales en `outbox` (RF-8.9).
 */
export function fusionarSnapshotRespuestas(
  locales: ReadonlyArray<CeldaRespuesta>,
  remotas: ReadonlyArray<CeldaRespuesta>,
  clavesEnOutbox: ReadonlySet<string>,
): ResultadoFusionSnapshot {
  const mapa = new Map<string, CeldaRespuesta>();
  for (const celda of locales) {
    mapa.set(
      claveRespuestaTriple(celda.evaluacionAulaId, celda.matriculaId, celda.itemCriterioId),
      celda,
    );
  }

  const actualizadas: CeldaRespuesta[] = [];
  let preservadasPorOutbox = 0;

  for (const remota of remotas) {
    const clave = claveRespuestaTriple(
      remota.evaluacionAulaId,
      remota.matriculaId,
      remota.itemCriterioId,
    );

    if (clavesEnOutbox.has(clave)) {
      preservadasPorOutbox += 1;
      continue;
    }

    const limpia: CeldaRespuesta = {
      ...remota,
      pendienteSync: false,
    };
    mapa.set(clave, limpia);
    actualizadas.push(limpia);
  }

  return {
    fusionadas: Array.from(mapa.values()),
    actualizadas,
    preservadasPorOutbox,
  };
}
