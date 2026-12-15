-- ============================================================================
-- T8: Políticas RLS estrictas (ENABLE + FORCE) en todas las tablas (RF-1, RNF-6)
-- ============================================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

DO $$
DECLARE
  v_tabla TEXT;
BEGIN
  FOR v_tabla IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_tabla);
  END LOOP;
END
$$;

-- 1. instituciones
CREATE POLICY instituciones_select ON public.instituciones
  FOR SELECT TO authenticated
  USING (public.es_miembro_activo(id) OR public.tiene_membresia_visible(id));

-- 2. perfiles_usuario (solo editable por su propio titular, RF-2.8)
CREATE POLICY perfiles_select ON public.perfiles_usuario
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.comparte_institucion_activa(id));

CREATE POLICY perfiles_insert ON public.perfiles_usuario
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY perfiles_update ON public.perfiles_usuario
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- 3. usuarios_roles
CREATE POLICY usuarios_roles_select ON public.usuarios_roles
  FOR SELECT TO authenticated
  USING (usuario_id = (SELECT auth.uid()) OR public.es_admin(institucion_id));

CREATE POLICY usuarios_roles_insert ON public.usuarios_roles
  FOR INSERT TO authenticated
  WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY usuarios_roles_update ON public.usuarios_roles
  FOR UPDATE TO authenticated
  USING (public.es_admin(institucion_id))
  WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY usuarios_roles_delete ON public.usuarios_roles
  FOR DELETE TO authenticated
  USING (public.es_admin(institucion_id));

-- 4. Catálogos (periodos, niveles, grados, areas)
CREATE POLICY periodos_select ON public.periodos
  FOR SELECT TO authenticated USING (public.es_miembro_activo(institucion_id));
CREATE POLICY periodos_escritura ON public.periodos
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY niveles_select ON public.niveles
  FOR SELECT TO authenticated USING (public.es_miembro_activo(institucion_id));
CREATE POLICY niveles_escritura ON public.niveles
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY grados_select ON public.grados
  FOR SELECT TO authenticated USING (public.es_miembro_activo(institucion_id));
CREATE POLICY grados_escritura ON public.grados
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY areas_select ON public.areas
  FOR SELECT TO authenticated USING (public.es_miembro_activo(institucion_id));
CREATE POLICY areas_escritura ON public.areas
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

-- 5. aulas y docentes_aulas
CREATE POLICY aulas_select ON public.aulas
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_aula(id));
CREATE POLICY aulas_insert ON public.aulas
  FOR INSERT TO authenticated WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY aulas_update ON public.aulas
  FOR UPDATE TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY aulas_delete ON public.aulas
  FOR DELETE TO authenticated USING (public.es_admin(institucion_id));

CREATE POLICY docentes_aulas_select ON public.docentes_aulas
  FOR SELECT TO authenticated
  USING (
    public.es_admin(institucion_id)
    OR (public.es_docente(institucion_id) AND docente_id = (SELECT auth.uid()))
  );
CREATE POLICY docentes_aulas_insert ON public.docentes_aulas
  FOR INSERT TO authenticated WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY docentes_aulas_update ON public.docentes_aulas
  FOR UPDATE TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY docentes_aulas_delete ON public.docentes_aulas
  FOR DELETE TO authenticated USING (public.es_admin(institucion_id));

-- 6. estudiantes y matriculas
CREATE POLICY estudiantes_select ON public.estudiantes
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_estudiante(id));
CREATE POLICY estudiantes_insert ON public.estudiantes
  FOR INSERT TO authenticated WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY estudiantes_update ON public.estudiantes
  FOR UPDATE TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY estudiantes_delete ON public.estudiantes
  FOR DELETE TO authenticated USING (public.es_admin(institucion_id));

CREATE POLICY matriculas_select ON public.matriculas
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_aula(aula_id));
CREATE POLICY matriculas_insert ON public.matriculas
  FOR INSERT TO authenticated WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY matriculas_update ON public.matriculas
  FOR UPDATE TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY matriculas_delete ON public.matriculas
  FOR DELETE TO authenticated USING (public.es_admin(institucion_id));

-- 7. instrumentos y su configuración (escritura exclusiva ADMIN, RF-1.4)
CREATE POLICY instrumentos_select ON public.instrumentos
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_instrumento(id));
CREATE POLICY instrumentos_insert ON public.instrumentos
  FOR INSERT TO authenticated WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY instrumentos_update ON public.instrumentos
  FOR UPDATE TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));
CREATE POLICY instrumentos_delete ON public.instrumentos
  FOR DELETE TO authenticated
  USING (public.es_admin(institucion_id) AND estado = 'BORRADOR');

CREATE POLICY instrumentos_grados_select ON public.instrumentos_grados
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_instrumento(instrumento_id));
CREATE POLICY instrumentos_grados_admin ON public.instrumentos_grados
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY agrupadores_select ON public.agrupadores
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_instrumento(instrumento_id));
CREATE POLICY agrupadores_admin ON public.agrupadores
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY items_criterios_select ON public.items_criterios
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_instrumento(instrumento_id));
CREATE POLICY items_criterios_admin ON public.items_criterios
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY valores_item_select ON public.valores_item
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_instrumento(instrumento_id));
CREATE POLICY valores_item_admin ON public.valores_item
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY valores_rubrica_select ON public.valores_rubrica
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_instrumento(instrumento_id));
CREATE POLICY valores_rubrica_admin ON public.valores_rubrica
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY escalas_logro_select ON public.escalas_logro
  FOR SELECT TO authenticated
  USING (
    public.es_admin(institucion_id)
    OR (instrumento_id IS NOT NULL AND public.docente_tiene_instrumento(instrumento_id))
  );
CREATE POLICY escalas_logro_admin ON public.escalas_logro
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

CREATE POLICY niveles_logro_select ON public.niveles_logro
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_escala(escala_id));
CREATE POLICY niveles_logro_admin ON public.niveles_logro
  FOR ALL TO authenticated
  USING (public.es_admin(institucion_id)) WITH CHECK (public.es_admin(institucion_id));

-- 8. evaluaciones_aula
CREATE POLICY evaluaciones_aula_select ON public.evaluaciones_aula
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_evaluacion(id));

-- 9. respuestas_estudiantes (ADMIN estrictamente solo lectura, RF-7.7)
CREATE POLICY respuestas_select ON public.respuestas_estudiantes
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id) OR public.docente_tiene_evaluacion(evaluacion_aula_id));

CREATE POLICY respuestas_insert_docente ON public.respuestas_estudiantes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.es_docente(institucion_id)
    AND public.docente_tiene_evaluacion(evaluacion_aula_id)
    AND public.evaluacion_abierta(evaluacion_aula_id)
    AND public.matricula_pertenece_evaluacion(matricula_id, evaluacion_aula_id)
    AND actualizado_por = (SELECT auth.uid())
  );

CREATE POLICY respuestas_update_docente ON public.respuestas_estudiantes
  FOR UPDATE TO authenticated
  USING (
    public.es_docente(institucion_id)
    AND public.docente_tiene_evaluacion(evaluacion_aula_id)
    AND public.evaluacion_abierta(evaluacion_aula_id)
    AND public.matricula_pertenece_evaluacion(matricula_id, evaluacion_aula_id)
  )
  WITH CHECK (
    public.es_docente(institucion_id)
    AND public.docente_tiene_evaluacion(evaluacion_aula_id)
    AND public.evaluacion_abierta(evaluacion_aula_id)
    AND public.matricula_pertenece_evaluacion(matricula_id, evaluacion_aula_id)
    AND actualizado_por = (SELECT auth.uid())
  );

-- 10. mutaciones_aplicadas y auditoria (solo lectura controlada; escritas por triggers/RPC)
CREATE POLICY mutaciones_aplicadas_select ON public.mutaciones_aplicadas
  FOR SELECT TO authenticated
  USING (
    (public.es_miembro_activo(institucion_id) AND usuario_id = (SELECT auth.uid()))
    OR public.es_admin(institucion_id)
  );

CREATE POLICY auditoria_select ON public.auditoria
  FOR SELECT TO authenticated
  USING (public.es_admin(institucion_id));
