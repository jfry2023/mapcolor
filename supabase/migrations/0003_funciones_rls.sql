-- ============================================================================
-- T7: Funciones auxiliares de seguridad para RLS (RF-1.2, RF-1.3, RF-1.8..1.10)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.institucion_activa_jwt()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NULLIF(((SELECT auth.jwt()) -> 'app_metadata' ->> 'institucion_activa_id'), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.tiene_membresia_visible(p_inst UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_inst IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.usuarios_roles ur
      WHERE ur.institucion_id = p_inst
        AND ur.usuario_id = (SELECT auth.uid())
        AND ur.estado IN ('ACTIVA', 'PENDIENTE')
    );
$$;

CREATE OR REPLACE FUNCTION public.es_miembro_activo(p_inst UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_inst IS NOT NULL
    AND p_inst = public.institucion_activa_jwt()
    AND EXISTS (
      SELECT 1
      FROM public.usuarios_roles ur
      WHERE ur.institucion_id = p_inst
        AND ur.usuario_id = (SELECT auth.uid())
        AND ur.estado = 'ACTIVA'
    );
$$;

CREATE OR REPLACE FUNCTION public.es_admin(p_inst UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_inst IS NOT NULL
    AND p_inst = public.institucion_activa_jwt()
    AND EXISTS (
      SELECT 1
      FROM public.usuarios_roles ur
      WHERE ur.institucion_id = p_inst
        AND ur.usuario_id = (SELECT auth.uid())
        AND ur.estado = 'ACTIVA'
        AND ur.rol = 'ADMIN'
    );
$$;

CREATE OR REPLACE FUNCTION public.es_docente(p_inst UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_inst IS NOT NULL
    AND p_inst = public.institucion_activa_jwt()
    AND EXISTS (
      SELECT 1
      FROM public.usuarios_roles ur
      WHERE ur.institucion_id = p_inst
        AND ur.usuario_id = (SELECT auth.uid())
        AND ur.estado = 'ACTIVA'
        AND ur.rol = 'DOCENTE'
    );
$$;

CREATE OR REPLACE FUNCTION public.comparte_institucion_activa(p_usuario UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios_roles ur_yo
    JOIN public.usuarios_roles ur_otro
      ON ur_otro.institucion_id = ur_yo.institucion_id
    WHERE ur_yo.institucion_id = public.institucion_activa_jwt()
      AND ur_yo.usuario_id = (SELECT auth.uid())
      AND ur_yo.estado = 'ACTIVA'
      AND ur_otro.usuario_id = p_usuario
      AND ur_otro.estado = 'ACTIVA'
  );
$$;

CREATE OR REPLACE FUNCTION public.docente_tiene_aula(p_aula UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.aulas a
    JOIN public.docentes_aulas da
      ON da.institucion_id = a.institucion_id AND da.aula_id = a.id
    WHERE a.id = p_aula
      AND public.es_docente(a.institucion_id)
      AND da.docente_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.docente_tiene_estudiante(p_estudiante UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.matriculas m
    JOIN public.docentes_aulas da
      ON da.institucion_id = m.institucion_id AND da.aula_id = m.aula_id
    WHERE m.estudiante_id = p_estudiante
      AND public.es_docente(m.institucion_id)
      AND da.docente_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.docente_tiene_evaluacion(p_eval UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.evaluaciones_aula ea
    JOIN public.instrumentos ins
      ON ins.institucion_id = ea.institucion_id AND ins.id = ea.instrumento_id
    JOIN public.docentes_aulas da
      ON da.institucion_id = ea.institucion_id AND da.aula_id = ea.aula_id
    WHERE ea.id = p_eval
      AND ins.estado <> 'BORRADOR'
      AND public.es_docente(ea.institucion_id)
      AND da.docente_id = (SELECT auth.uid())
      AND (da.area_id IS NULL OR da.area_id = ins.area_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.docente_tiene_instrumento(p_instrumento UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.instrumentos ins
    JOIN public.evaluaciones_aula ea
      ON ea.institucion_id = ins.institucion_id AND ea.instrumento_id = ins.id
    JOIN public.docentes_aulas da
      ON da.institucion_id = ea.institucion_id AND da.aula_id = ea.aula_id
    WHERE ins.id = p_instrumento
      AND ins.estado <> 'BORRADOR'
      AND public.es_docente(ins.institucion_id)
      AND da.docente_id = (SELECT auth.uid())
      AND (da.area_id IS NULL OR da.area_id = ins.area_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.docente_tiene_escala(p_escala UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.escalas_logro e
    WHERE e.id = p_escala
      AND e.instrumento_id IS NOT NULL
      AND public.docente_tiene_instrumento(e.instrumento_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.evaluacion_abierta(p_eval UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.evaluaciones_aula ea
    JOIN public.instrumentos ins
      ON ins.institucion_id = ea.institucion_id AND ins.id = ea.instrumento_id
    WHERE ea.id = p_eval
      AND ins.estado = 'PUBLICADO'
  );
$$;

CREATE OR REPLACE FUNCTION public.matricula_pertenece_evaluacion(p_mat UUID, p_eval UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.evaluaciones_aula ea
    JOIN public.matriculas m
      ON m.institucion_id = ea.institucion_id AND m.aula_id = ea.aula_id
    WHERE ea.id = p_eval
      AND m.id = p_mat
  );
$$;
