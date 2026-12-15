import { useCallback } from 'react';
import type { ConfiguracionInstrumento, ValorCelda } from '../../dominio';

export type AccionTecladoMatriz =
  | { readonly tipo: 'MOVER'; readonly dFila: number; readonly dCol: number }
  | { readonly tipo: 'VALOR'; readonly valor: ValorCelda };

/**
 * Resuelve pulsaciones de teclado (flechas, Backspace/Delete o alias de captura)
 * en acciones puras de la matriz, respetando `permiteParcial` (RF-7.4, CL-8).
 */
export function resolverAtajoTeclado(
  tecla: string,
  config: ConfiguracionInstrumento,
): AccionTecladoMatriz | null {
  switch (tecla) {
    case 'ArrowUp':
      return { tipo: 'MOVER', dFila: -1, dCol: 0 };
    case 'ArrowDown':
      return { tipo: 'MOVER', dFila: 1, dCol: 0 };
    case 'ArrowLeft':
      return { tipo: 'MOVER', dFila: 0, dCol: -1 };
    case 'ArrowRight':
      return { tipo: 'MOVER', dFila: 0, dCol: 1 };
    case 'Backspace':
    case 'Delete':
      return { tipo: 'VALOR', valor: { tipo: 'VACIA' } };
  }

  const teclaNorm = tecla.trim().toUpperCase();
  if (teclaNorm.length === 0) return null;

  if (config.tipoMotor === 'ITEMS') {
    const encontrado = config.valores.find(
      (v) =>
        (config.permiteParcial || v.valor !== 'PARCIAL') &&
        (v.aliasCaptura.trim().toUpperCase() === teclaNorm || v.simbolo === tecla),
    );
    if (encontrado !== undefined) {
      return { tipo: 'VALOR', valor: { tipo: 'ITEM', valor: encontrado.valor } };
    }
    return null;
  }

  const letra = config.valores.find((v) => v.codigo.trim().toUpperCase() === teclaNorm);
  if (letra !== undefined) {
    return { tipo: 'VALOR', valor: { tipo: 'RUBRICA', valorRubricaId: letra.id } };
  }

  return null;
}

export function useAtajosMatriz(
  config: ConfiguracionInstrumento,
  soloLectura: boolean,
  onAccion: (accion: AccionTecladoMatriz) => void,
): (tecla: string) => void {
  return useCallback(
    (tecla: string) => {
      const accion = resolverAtajoTeclado(tecla, config);
      if (accion === null) return;
      if (soloLectura && accion.tipo === 'VALOR') return;
      onAccion(accion);
    },
    [config, soloLectura, onAccion],
  );
}
