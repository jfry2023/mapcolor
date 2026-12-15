import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ESTADOS_INSTRUMENTO,
  ESTADOS_MATRICULA,
  ESTADOS_MEMBRESIA,
  MOTIVOS_RECHAZO_MUTACION,
  ROLES_USUARIO,
  TIPOS_MOTOR,
  VALORES_ITEM,
  claveCelda,
  crearAgrupadorId,
  crearAreaId,
  crearAulaId,
  crearEscalaId,
  crearEstudianteId,
  crearEvaluacionAulaId,
  crearGradoId,
  crearInstitucionId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearMutacionId,
  crearNivelId,
  crearNivelLogroId,
  crearPeriodoId,
  crearUsuarioId,
  crearValorRubricaId,
  desempaquetarO,
  err,
  esErr,
  esOk,
  mapearOk,
  ok,
  type ConfiguracionInstrumentoItems,
  type ConfiguracionInstrumentoRubrica,
  type Estudiante,
  type NivelLogro,
} from '../../src/dominio';

const CARPETA_DOMINIO = resolve(__dirname, '../../src/dominio');

describe('T4 — Contratos puros de src/dominio/ (RF-1.1, RF-3.1, RF-4.1, RF-5.1, RF-6.1, RNF-1)', () => {
  it('Result<T, E> discrimina correctamente éxito y error sin excepciones (RNF-1)', () => {
    const exito = ok(167);
    const fallo = err({ codigo: 'RANGO_INVALIDO' as const });

    expect(esOk(exito)).toBe(true);
    expect(esErr(exito)).toBe(false);
    expect(esErr(fallo)).toBe(true);
    expect(esOk(fallo)).toBe(false);

    const duplicado = mapearOk(exito, (v) => v * 2);
    expect(esOk(duplicado) && duplicado.valor).toBe(334);

    const preservado = mapearOk(fallo, (v: number) => v * 2);
    expect(esErr(preservado) && preservado.error.codigo).toBe('RANGO_INVALIDO');

    expect(desempaquetarO(exito, 0)).toBe(167);
    expect(desempaquetarO(fallo, 0)).toBe(0);
  });

  it('constructores de IDs marcados validan cadenas no vacías y recortan espacios', () => {
    const inst = crearInstitucionId('  inst-001  ');
    expect(esOk(inst) && inst.valor).toBe('inst-001');

    const vacio = crearInstitucionId('   ');
    expect(esErr(vacio) && vacio.error).toBe('ID_VACIO');

    expect(esOk(crearPeriodoId('per-2026'))).toBe(true);
    expect(esOk(crearNivelId('niv-prim'))).toBe(true);
    expect(esOk(crearGradoId('gra-1'))).toBe(true);
    expect(esOk(crearAreaId('area-mat'))).toBe(true);
    expect(esOk(crearAulaId('aula-1a'))).toBe(true);
    expect(esOk(crearUsuarioId('usr-1'))).toBe(true);
    expect(esOk(crearEstudianteId('est-1'))).toBe(true);
    expect(esOk(crearMatriculaId('mat-1'))).toBe(true);
    expect(esOk(crearInstrumentoId('ins-1'))).toBe(true);
    expect(esOk(crearAgrupadorId('agr-1'))).toBe(true);
    expect(esOk(crearItemCriterioId('item-1'))).toBe(true);
    expect(esOk(crearValorRubricaId('val-a'))).toBe(true);
    expect(esOk(crearEscalaId('esc-1'))).toBe(true);
    expect(esOk(crearNivelLogroId('niv-logro-1'))).toBe(true);
    expect(esOk(crearEvaluacionAulaId('eval-1'))).toBe(true);
    expect(esOk(crearMutacionId('550e8400-e29b-41d4-a716-446655440000'))).toBe(true);
  });

  it('define exactamente 2 roles RBAC (ADMIN y DOCENTE) y ciclo de membresía e instrumento (RF-1.1, RF-3.5)', () => {
    expect(ROLES_USUARIO).toEqual(['ADMIN', 'DOCENTE']);
    expect(ESTADOS_MEMBRESIA).toEqual(['PENDIENTE', 'ACTIVA', 'INACTIVA']);
    expect(TIPOS_MOTOR).toEqual(['ITEMS', 'RUBRICA_CRITERIOS']);
    expect(ESTADOS_INSTRUMENTO).toEqual(['BORRADOR', 'PUBLICADO', 'CERRADO']);
    expect(ESTADOS_MATRICULA).toEqual(['ACTIVO', 'RETIRADO']);
    expect(VALORES_ITEM).toEqual(['CORRECTA', 'PARCIAL', 'INCORRECTA', 'OMITIDA']);
    expect(MOTIVOS_RECHAZO_MUTACION).toContain('SIN_ASIGNACION');
    expect(MOTIVOS_RECHAZO_MUTACION).toContain('INSTRUMENTO_CERRADO');
  });

  it('soporta contratos agnósticos para Motor A, Motor B, escalas y estudiante con código opcional (RF-2.2, RF-3.1, RF-4.1, RF-5.1, RF-6.1)', () => {
    const instId = desempaquetarO(crearInstitucionId('inst-1'), '' as never);
    const estId = desempaquetarO(crearEstudianteId('est-1'), '' as never);
    const matId = desempaquetarO(crearMatriculaId('mat-1'), '' as never);
    const itemId = desempaquetarO(crearItemCriterioId('p1'), '' as never);
    const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);
    const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);
    const niv1Id = desempaquetarO(crearNivelLogroId('nl-1'), '' as never);
    const niv2Id = desempaquetarO(crearNivelLogroId('nl-2'), '' as never);

    const estudianteSinCodigo: Estudiante = {
      id: estId,
      institucionId: instId,
      codigo: null,
      apellidos: 'ALVAREZ JULCA',
      nombres: 'ALESSIA BRENDA',
    };
    expect(estudianteSinCodigo.codigo).toBeNull();
    expect(claveCelda(matId, itemId)).toBe('mat-1::p1');

    const niveles: ReadonlyArray<NivelLogro> = [
      {
        id: niv1Id,
        escalaId: escId,
        orden: 1,
        nombre: 'Inicio',
        abreviatura: 'I',
        color: '#EF4444',
        limiteInferiorCent: 0,
        limiteSuperiorCent: 400,
      },
      {
        id: niv2Id,
        escalaId: escId,
        orden: 2,
        nombre: 'Logrado',
        abreviatura: 'L',
        color: '#22C55E',
        limiteInferiorCent: 400,
        limiteSuperiorCent: 700,
      },
    ];

    const configA: ConfiguracionInstrumentoItems = {
      instrumentoId: insId,
      tipoMotor: 'ITEMS',
      permiteParcial: false,
      pesoParcialCent: 0,
      umbralCriticoCent: 5000,
      agrupadores: [],
      valores: [
        {
          valor: 'CORRECTA',
          etiqueta: 'Adecuadas',
          simbolo: '√',
          aliasCaptura: 'C',
          color: '#00B050',
        },
        {
          valor: 'INCORRECTA',
          etiqueta: 'Inadecuadas',
          simbolo: 'x',
          aliasCaptura: 'X',
          color: '#FF0000',
        },
        {
          valor: 'OMITIDA',
          etiqueta: 'Omitidas',
          simbolo: '−',
          aliasCaptura: '-',
          color: '#9CA3AF',
        },
      ],
      items: [
        {
          id: itemId,
          agrupadorId: null,
          codigo: 'P1',
          descripcion: 'Pregunta 1',
          puntajeMaximoCent: 100,
          orden: 1,
        },
      ],
      niveles,
    };

    const valC = desempaquetarO(crearValorRubricaId('vr-c'), '' as never);
    const valA = desempaquetarO(crearValorRubricaId('vr-a'), '' as never);

    const configB: ConfiguracionInstrumentoRubrica = {
      instrumentoId: insId,
      tipoMotor: 'RUBRICA_CRITERIOS',
      umbralCriticoCent: 5000,
      agrupadores: [],
      criterios: [
        {
          id: itemId,
          agrupadorId: null,
          codigo: 'C1',
          descripcion: 'Criterio 1',
          orden: 1,
        },
      ],
      valores: [
        { id: valC, codigo: 'C', etiqueta: 'Inadecuadas', pesoCent: 100, color: '#FF0000', orden: 1 },
        { id: valA, codigo: 'A', etiqueta: 'Adecuadas', pesoCent: 300, color: '#00B050', orden: 2 },
      ],
      niveles,
    };

    expect(configA.permiteParcial).toBe(false);
    expect(configB.valores).toHaveLength(2);
  });

  it('ningún archivo en src/dominio/ importa dependencias externas fuera de src/dominio/', () => {
    const archivos = readdirSync(CARPETA_DOMINIO).filter((nombre) => nombre.endsWith('.ts'));
    expect(archivos.length).toBeGreaterThanOrEqual(7);

    for (const archivo of archivos) {
      const fuente = readFileSync(resolve(CARPETA_DOMINIO, archivo), 'utf-8');
      const importaciones = [...fuente.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const origen of importaciones) {
        expect(origen?.startsWith('./')).toBe(true);
      }
    }
  });
});
