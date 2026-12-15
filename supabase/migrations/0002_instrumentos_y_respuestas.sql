-- ============================================================================
-- T6: Instrumentos, escalas, evaluaciones, respuestas, idempotencia y auditoría
-- ============================================================================

CREATE TABLE public.instrumentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  periodo_id UUID NOT NULL,
  nivel_id UUID NOT NULL,
  area_id UUID NOT NULL,
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  competencia TEXT NULL,
  tipo_motor public.tipo_motor NOT NULL,
  permite_parcial BOOLEAN NOT NULL DEFAULT true,
  peso_parcial NUMERIC(4,2) NOT NULL DEFAULT 0.00,
  umbral_critico NUMERIC(5,2) NOT NULL DEFAULT 50.00,
  estado public.estado_instrumento NOT NULL DEFAULT 'BORRADOR',
  version_estructura INT NOT NULL DEFAULT 1 CHECK (version_estructura >= 1),
  instrumento_origen_id UUID NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  CHECK (peso_parcial >= 0 AND peso_parcial < 1),
  CHECK (umbral_critico >= 0 AND umbral_critico <= 100),
  CHECK (
    (tipo_motor = 'ITEMS' AND (permite_parcial OR peso_parcial = 0))
    OR (tipo_motor = 'RUBRICA_CRITERIOS' AND NOT permite_parcial AND peso_parcial = 0)
  ),
  FOREIGN KEY (institucion_id, periodo_id)
    REFERENCES public.periodos(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, nivel_id)
    REFERENCES public.niveles(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, area_id)
    REFERENCES public.areas(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, instrumento_origen_id)
    REFERENCES public.instrumentos(institucion_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.instrumentos_grados (
  institucion_id UUID NOT NULL,
  instrumento_id UUID NOT NULL,
  grado_id UUID NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (instrumento_id, grado_id),
  FOREIGN KEY (institucion_id, instrumento_id)
    REFERENCES public.instrumentos(institucion_id, id) ON DELETE CASCADE,
  FOREIGN KEY (institucion_id, grado_id)
    REFERENCES public.grados(institucion_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.agrupadores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  instrumento_id UUID NOT NULL,
  tipo TEXT NOT NULL CHECK (btrim(tipo) <> ''),
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  orden INT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (instrumento_id, orden),
  FOREIGN KEY (institucion_id, instrumento_id)
    REFERENCES public.instrumentos(institucion_id, id) ON DELETE CASCADE
);

CREATE TABLE public.items_criterios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  instrumento_id UUID NOT NULL,
  agrupador_id UUID NULL,
  codigo TEXT NOT NULL CHECK (btrim(codigo) <> ''),
  descripcion TEXT NOT NULL CHECK (btrim(descripcion) <> ''),
  puntaje_maximo NUMERIC(7,2) NOT NULL DEFAULT 1.00 CHECK (puntaje_maximo >= 0.01),
  orden INT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (instrumento_id, codigo),
  UNIQUE (instrumento_id, orden),
  FOREIGN KEY (institucion_id, instrumento_id)
    REFERENCES public.instrumentos(institucion_id, id) ON DELETE CASCADE,
  FOREIGN KEY (institucion_id, agrupador_id)
    REFERENCES public.agrupadores(institucion_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.valores_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  instrumento_id UUID NOT NULL,
  valor public.valor_item NOT NULL,
  etiqueta TEXT NOT NULL CHECK (btrim(etiqueta) <> ''),
  simbolo TEXT NOT NULL CHECK (btrim(simbolo) <> ''),
  alias_captura TEXT NOT NULL CHECK (btrim(alias_captura) <> ''),
  color CHAR(7) NOT NULL CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (instrumento_id, valor),
  UNIQUE (instrumento_id, simbolo),
  FOREIGN KEY (institucion_id, instrumento_id)
    REFERENCES public.instrumentos(institucion_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX idx_valores_item_alias_unico
  ON public.valores_item (instrumento_id, upper(btrim(alias_captura)));

CREATE TABLE public.valores_rubrica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  instrumento_id UUID NOT NULL,
  codigo TEXT NOT NULL CHECK (btrim(codigo) <> ''),
  etiqueta TEXT NOT NULL CHECK (btrim(etiqueta) <> ''),
  peso NUMERIC(6,2) NOT NULL,
  color CHAR(7) NOT NULL CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  orden INT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (instrumento_id, codigo),
  UNIQUE (instrumento_id, peso),
  UNIQUE (instrumento_id, orden),
  FOREIGN KEY (institucion_id, instrumento_id)
    REFERENCES public.instrumentos(institucion_id, id) ON DELETE CASCADE
);

CREATE TABLE public.escalas_logro (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL REFERENCES public.instituciones(id) ON DELETE CASCADE,
  instrumento_id UUID NULL,
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  tipo_motor public.tipo_motor NOT NULL,
  es_plantilla BOOLEAN NOT NULL DEFAULT false,
  invalida BOOLEAN NOT NULL DEFAULT false,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  CHECK ((es_plantilla AND instrumento_id IS NULL) OR (NOT es_plantilla AND instrumento_id IS NOT NULL)),
  FOREIGN KEY (institucion_id, instrumento_id)
    REFERENCES public.instrumentos(institucion_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX idx_escalas_logro_instrumento_unico
  ON public.escalas_logro (instrumento_id)
  WHERE instrumento_id IS NOT NULL;

CREATE TABLE public.niveles_logro (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  escala_id UUID NOT NULL,
  orden INT NOT NULL,
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  abreviatura TEXT NOT NULL CHECK (btrim(abreviatura) <> ''),
  color CHAR(7) NOT NULL CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  limite_inferior NUMERIC(10,2) NOT NULL,
  limite_superior NUMERIC(10,2) NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (escala_id, orden),
  CHECK (limite_inferior < limite_superior),
  FOREIGN KEY (institucion_id, escala_id)
    REFERENCES public.escalas_logro(institucion_id, id) ON DELETE CASCADE
);

CREATE TABLE public.evaluaciones_aula (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  instrumento_id UUID NOT NULL,
  aula_id UUID NOT NULL,
  fecha_aplicacion DATE NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (instrumento_id, aula_id),
  FOREIGN KEY (institucion_id, instrumento_id)
    REFERENCES public.instrumentos(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, aula_id)
    REFERENCES public.aulas(institucion_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.respuestas_estudiantes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  evaluacion_aula_id UUID NOT NULL,
  matricula_id UUID NOT NULL,
  item_criterio_id UUID NOT NULL,
  valor_item public.valor_item NULL,
  valor_rubrica_id UUID NULL,
  client_mutation_id UUID NOT NULL,
  client_updated_at TIMESTAMPTZ NOT NULL,
  actualizado_por UUID NOT NULL REFERENCES public.perfiles_usuario(id),
  dispositivo_id TEXT NOT NULL CHECK (btrim(dispositivo_id) <> ''),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (evaluacion_aula_id, matricula_id, item_criterio_id),
  CHECK (NOT (valor_item IS NOT NULL AND valor_rubrica_id IS NOT NULL)),
  FOREIGN KEY (institucion_id, evaluacion_aula_id)
    REFERENCES public.evaluaciones_aula(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, matricula_id)
    REFERENCES public.matriculas(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, item_criterio_id)
    REFERENCES public.items_criterios(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, valor_rubrica_id)
    REFERENCES public.valores_rubrica(institucion_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_respuestas_evaluacion_actualizado
  ON public.respuestas_estudiantes (evaluacion_aula_id, actualizado_en);

CREATE TABLE public.mutaciones_aplicadas (
  client_mutation_id UUID PRIMARY KEY,
  institucion_id UUID NOT NULL REFERENCES public.instituciones(id) ON DELETE CASCADE,
  evaluacion_aula_id UUID NOT NULL,
  usuario_id UUID NOT NULL REFERENCES public.perfiles_usuario(id),
  resultado TEXT NOT NULL,
  aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.auditoria (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  institucion_id UUID NOT NULL REFERENCES public.instituciones(id) ON DELETE CASCADE,
  tabla TEXT NOT NULL,
  registro_id UUID NOT NULL,
  accion TEXT NOT NULL,
  usuario_id UUID NULL,
  antes JSONB NULL,
  despues JSONB NULL,
  motivo TEXT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
