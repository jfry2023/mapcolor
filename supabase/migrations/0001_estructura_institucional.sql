-- ============================================================================
-- T5: Estructura institucional, usuarios, aulas y matrículas (RF-1, RF-2, RNF-6)
-- ============================================================================

CREATE TYPE public.rol_usuario AS ENUM ('ADMIN', 'DOCENTE');
CREATE TYPE public.estado_membresia AS ENUM ('PENDIENTE', 'ACTIVA', 'INACTIVA');
CREATE TYPE public.tipo_motor AS ENUM ('ITEMS', 'RUBRICA_CRITERIOS');
CREATE TYPE public.estado_instrumento AS ENUM ('BORRADOR', 'PUBLICADO', 'CERRADO');
CREATE TYPE public.valor_item AS ENUM ('CORRECTA', 'PARCIAL', 'INCORRECTA', 'OMITIDA');
CREATE TYPE public.estado_matricula AS ENUM ('ACTIVO', 'RETIRADO');

CREATE TABLE public.instituciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  codigo_modular TEXT UNIQUE,
  activo BOOLEAN NOT NULL DEFAULT true,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.perfiles_usuario (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (btrim(email) <> ''),
  nombres TEXT NOT NULL CHECK (btrim(nombres) <> ''),
  apellidos TEXT NOT NULL CHECK (btrim(apellidos) <> ''),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.usuarios_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL REFERENCES public.instituciones(id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES public.perfiles_usuario(id) ON DELETE CASCADE,
  rol public.rol_usuario NOT NULL,
  estado public.estado_membresia NOT NULL DEFAULT 'PENDIENTE',
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (institucion_id, usuario_id)
);

CREATE INDEX idx_usuarios_roles_activos
  ON public.usuarios_roles (usuario_id, institucion_id)
  WHERE estado = 'ACTIVA';

CREATE TABLE public.periodos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL REFERENCES public.instituciones(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  fecha_inicio DATE,
  fecha_fin DATE,
  archivado BOOLEAN NOT NULL DEFAULT false,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (institucion_id, nombre)
);

CREATE TABLE public.niveles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL REFERENCES public.instituciones(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  orden INT NOT NULL,
  archivado BOOLEAN NOT NULL DEFAULT false,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (institucion_id, nombre)
);

CREATE TABLE public.grados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  nivel_id UUID NOT NULL,
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  orden INT NOT NULL,
  archivado BOOLEAN NOT NULL DEFAULT false,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (nivel_id, nombre),
  FOREIGN KEY (institucion_id, nivel_id)
    REFERENCES public.niveles(institucion_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL REFERENCES public.instituciones(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL CHECK (btrim(nombre) <> ''),
  archivado BOOLEAN NOT NULL DEFAULT false,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (institucion_id, nombre)
);

CREATE TABLE public.aulas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  periodo_id UUID NOT NULL,
  grado_id UUID NOT NULL,
  seccion TEXT NOT NULL CHECK (btrim(seccion) <> ''),
  archivado BOOLEAN NOT NULL DEFAULT false,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (institucion_id, periodo_id, grado_id, seccion),
  FOREIGN KEY (institucion_id, periodo_id)
    REFERENCES public.periodos(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, grado_id)
    REFERENCES public.grados(institucion_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.docentes_aulas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  aula_id UUID NOT NULL,
  docente_id UUID NOT NULL REFERENCES public.perfiles_usuario(id) ON DELETE CASCADE,
  area_id UUID NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE NULLS NOT DISTINCT (aula_id, docente_id, area_id),
  FOREIGN KEY (institucion_id, aula_id)
    REFERENCES public.aulas(institucion_id, id) ON DELETE CASCADE,
  FOREIGN KEY (institucion_id, area_id)
    REFERENCES public.areas(institucion_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.estudiantes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL REFERENCES public.instituciones(id) ON DELETE CASCADE,
  codigo TEXT NULL,
  apellidos TEXT NOT NULL CHECK (btrim(apellidos) <> ''),
  nombres TEXT NOT NULL CHECK (btrim(nombres) <> ''),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id)
);

CREATE UNIQUE INDEX idx_estudiantes_institucion_codigo
  ON public.estudiantes (institucion_id, codigo)
  WHERE codigo IS NOT NULL;

CREATE TABLE public.matriculas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion_id UUID NOT NULL,
  aula_id UUID NOT NULL,
  estudiante_id UUID NOT NULL,
  orden_lista INT NOT NULL CHECK (orden_lista >= 1),
  estado public.estado_matricula NOT NULL DEFAULT 'ACTIVO',
  fecha_retiro TIMESTAMPTZ NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (institucion_id, id),
  UNIQUE (aula_id, estudiante_id),
  FOREIGN KEY (institucion_id, aula_id)
    REFERENCES public.aulas(institucion_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institucion_id, estudiante_id)
    REFERENCES public.estudiantes(institucion_id, id) ON DELETE RESTRICT
);
