-- ============================================================================
-- T9: Triggers de bloqueo estructural, protección de último ADMIN y auditoría
-- ============================================================================

CREATE OR REPLACE FUNCTION public.actualizar_marca_tiempo()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  v_tabla TEXT;
BEGIN
  FOR v_tabla IN
    SELECT unnest(ARRAY[
      'instituciones', 'perfiles_usuario', 'usuarios_roles', 'periodos', 'niveles',
      'grados', 'areas', 'aulas', 'docentes_aulas', 'estudiantes', 'matriculas',
      'instrumentos', 'agrupadores', 'items_criterios', 'valores_item',
      'valores_rubrica', 'escalas_logro', 'niveles_logro', 'evaluaciones_aula',
      'respuestas_estudiantes'
    ])
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%I_actualizado_en BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.actualizar_marca_tiempo()',
      v_tabla, v_tabla
    );
  END LOOP;
END
$$;

-- Protección del último ADMIN activo (RF-2.9, CL-27)
CREATE OR REPLACE FUNCTION public.proteger_ultimo_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_otros_admins INT;
BEGIN
  IF OLD.rol = 'ADMIN' AND OLD.estado = 'ACTIVA' THEN
    IF TG_OP = 'DELETE' OR NEW.rol <> 'ADMIN' OR NEW.estado <> 'ACTIVA' THEN
      SELECT count(*)::int INTO v_otros_admins
      FROM public.usuarios_roles ur
      WHERE ur.institucion_id = OLD.institucion_id
        AND ur.rol = 'ADMIN'
        AND ur.estado = 'ACTIVA'
        AND ur.id <> OLD.id;

      IF v_otros_admins = 0 THEN
        RAISE EXCEPTION 'No se puede desactivar, eliminar ni degradar al último ADMIN activo de la institución'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_proteger_ultimo_admin
  BEFORE UPDATE OR DELETE ON public.usuarios_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.proteger_ultimo_admin();

-- Validar que docente_id en docentes_aulas tenga rol DOCENTE activo
CREATE OR REPLACE FUNCTION public.validar_docente_en_asignacion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.usuarios_roles ur
    WHERE ur.institucion_id = NEW.institucion_id
      AND ur.usuario_id = NEW.docente_id
      AND ur.rol = 'DOCENTE'
      AND ur.estado = 'ACTIVA'
  ) THEN
    RAISE EXCEPTION 'El usuario asignado al aula debe tener rol DOCENTE activo en la institución'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validar_docente_en_asignacion
  BEFORE INSERT OR UPDATE ON public.docentes_aulas
  FOR EACH ROW
  EXECUTE FUNCTION public.validar_docente_en_asignacion();

-- Bloqueo estructural de instrumentos fuera de BORRADOR (RF-3.5, RF-3.6, CL-31)
CREATE OR REPLACE FUNCTION public.bloquear_estructura_instrumento()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.estado <> 'BORRADOR' THEN
      RAISE EXCEPTION 'Solo se puede eliminar un instrumento en estado BORRADOR'
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM public.evaluaciones_aula ea
      JOIN public.respuestas_estudiantes re ON re.evaluacion_aula_id = ea.id
      WHERE ea.instrumento_id = OLD.id
    ) THEN
      RAISE EXCEPTION 'No se puede eliminar un instrumento que posee respuestas registradas'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.estado <> 'BORRADOR' THEN
    IF NEW.tipo_motor <> OLD.tipo_motor OR NEW.permite_parcial <> OLD.permite_parcial THEN
      RAISE EXCEPTION 'La estructura del instrumento está bloqueada tras salir de BORRADOR; duplíquelo como nueva versión'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_bloquear_estructura_instrumento
  BEFORE UPDATE OR DELETE ON public.instrumentos
  FOR EACH ROW
  EXECUTE FUNCTION public.bloquear_estructura_instrumento();

-- Recalcular validez de dominio de la escala en BORRADOR (RF-4.7)
CREATE OR REPLACE FUNCTION public._verificar_dominio_escala_borrador(p_instrumento_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tipo public.tipo_motor;
  v_escala_id UUID;
  v_dom_min NUMERIC(10,2);
  v_dom_max NUMERIC(10,2);
  v_esc_min NUMERIC(10,2);
  v_esc_max NUMERIC(10,2);
BEGIN
  SELECT tipo_motor INTO v_tipo FROM public.instrumentos WHERE id = p_instrumento_id;
  SELECT id INTO v_escala_id FROM public.escalas_logro WHERE instrumento_id = p_instrumento_id;

  IF v_escala_id IS NULL THEN
    RETURN;
  END IF;

  SELECT min(limite_inferior), max(limite_superior)
  INTO v_esc_min, v_esc_max
  FROM public.niveles_logro
  WHERE escala_id = v_escala_id;

  IF v_esc_min IS NULL THEN
    RETURN;
  END IF;

  IF v_tipo = 'ITEMS' THEN
    v_dom_min := 0.00;
    SELECT COALESCE(sum(puntaje_maximo), 0.00) INTO v_dom_max
    FROM public.items_criterios
    WHERE instrumento_id = p_instrumento_id;
  ELSE
    SELECT min(peso), max(peso) INTO v_dom_min, v_dom_max
    FROM public.valores_rubrica
    WHERE instrumento_id = p_instrumento_id;
  END IF;

  IF v_dom_min IS NULL OR v_dom_max IS NULL OR v_esc_min <> v_dom_min OR v_esc_max <> v_dom_max THEN
    UPDATE public.escalas_logro SET invalida = true WHERE id = v_escala_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.bloquear_hijos_estructurales()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ins_id UUID;
  v_estado public.estado_instrumento;
  v_tipo public.tipo_motor;
BEGIN
  v_ins_id := COALESCE(NEW.instrumento_id, OLD.instrumento_id);
  SELECT estado, tipo_motor INTO v_estado, v_tipo
  FROM public.instrumentos
  WHERE id = v_ins_id;

  IF TG_TABLE_NAME = 'valores_rubrica' AND v_tipo <> 'RUBRICA_CRITERIOS' THEN
    RAISE EXCEPTION 'valores_rubrica solo aplica a instrumentos RUBRICA_CRITERIOS'
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_TABLE_NAME = 'valores_item' AND v_tipo <> 'ITEMS' THEN
    RAISE EXCEPTION 'valores_item solo aplica a instrumentos ITEMS'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_estado <> 'BORRADOR' THEN
    IF TG_TABLE_NAME = 'items_criterios' THEN
      IF TG_OP IN ('INSERT', 'DELETE')
         OR NEW.orden <> OLD.orden
         OR NEW.puntaje_maximo <> OLD.puntaje_maximo
         OR NEW.codigo <> OLD.codigo THEN
        RAISE EXCEPTION 'No se pueden agregar, eliminar, reordenar ni cambiar puntajes de preguntas/criterios en un instrumento publicado o cerrado'
          USING ERRCODE = 'check_violation';
      END IF;
    ELSIF TG_TABLE_NAME = 'valores_rubrica' THEN
      IF TG_OP IN ('INSERT', 'DELETE')
         OR NEW.codigo <> OLD.codigo
         OR NEW.peso <> OLD.peso THEN
        RAISE EXCEPTION 'No se pueden agregar, eliminar ni cambiar códigos o pesos de rúbrica en un instrumento publicado o cerrado'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.post_cambio_estructural_borrador()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ins_id UUID;
  v_estado public.estado_instrumento;
BEGIN
  v_ins_id := COALESCE(NEW.instrumento_id, OLD.instrumento_id);
  SELECT estado INTO v_estado FROM public.instrumentos WHERE id = v_ins_id;

  IF v_estado = 'BORRADOR' THEN
    UPDATE public.instrumentos
    SET version_estructura = version_estructura + 1
    WHERE id = v_ins_id;

    PERFORM public._verificar_dominio_escala_borrador(v_ins_id);
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_bloquear_items_criterios
  BEFORE INSERT OR UPDATE OR DELETE ON public.items_criterios
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_hijos_estructurales();

CREATE TRIGGER trg_post_items_criterios_borrador
  AFTER INSERT OR UPDATE OR DELETE ON public.items_criterios
  FOR EACH ROW EXECUTE FUNCTION public.post_cambio_estructural_borrador();

CREATE TRIGGER trg_bloquear_valores_rubrica
  BEFORE INSERT OR UPDATE OR DELETE ON public.valores_rubrica
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_hijos_estructurales();

CREATE TRIGGER trg_post_valores_rubrica_borrador
  AFTER INSERT OR UPDATE OR DELETE ON public.valores_rubrica
  FOR EACH ROW EXECUTE FUNCTION public.post_cambio_estructural_borrador();

CREATE TRIGGER trg_validar_tipo_valores_item
  BEFORE INSERT OR UPDATE ON public.valores_item
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_hijos_estructurales();

-- Auditoría automática de cambios de configuración (RF-3.7, CL-15)
CREATE OR REPLACE FUNCTION public.auditar_configuracion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inst_id UUID;
  v_reg_id UUID;
BEGIN
  v_inst_id := COALESCE(NEW.institucion_id, OLD.institucion_id);
  v_reg_id := COALESCE(NEW.id, OLD.id);

  IF TG_TABLE_NAME = 'instrumentos' AND TG_OP = 'UPDATE' THEN
    IF NEW.peso_parcial IS NOT DISTINCT FROM OLD.peso_parcial
       AND NEW.umbral_critico IS NOT DISTINCT FROM OLD.umbral_critico
       AND NEW.estado IS NOT DISTINCT FROM OLD.estado THEN
      RETURN NULL;
    END IF;
  END IF;

  INSERT INTO public.auditoria (institucion_id, tabla, registro_id, accion, usuario_id, antes, despues)
  VALUES (
    v_inst_id,
    TG_TABLE_NAME,
    v_reg_id,
    TG_OP,
    (SELECT auth.uid()),
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END
  );

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_auditar_instrumentos
  AFTER UPDATE ON public.instrumentos
  FOR EACH ROW EXECUTE FUNCTION public.auditar_configuracion();

CREATE TRIGGER trg_auditar_niveles_logro
  AFTER INSERT OR UPDATE OR DELETE ON public.niveles_logro
  FOR EACH ROW EXECUTE FUNCTION public.auditar_configuracion();

CREATE TRIGGER trg_auditar_valores_item
  AFTER UPDATE ON public.valores_item
  FOR EACH ROW EXECUTE FUNCTION public.auditar_configuracion();

CREATE TRIGGER trg_auditar_valores_rubrica
  AFTER UPDATE ON public.valores_rubrica
  FOR EACH ROW EXECUTE FUNCTION public.auditar_configuracion();

CREATE TRIGGER trg_auditar_docentes_aulas
  AFTER INSERT OR UPDATE OR DELETE ON public.docentes_aulas
  FOR EACH ROW EXECUTE FUNCTION public.auditar_configuracion();

CREATE TRIGGER trg_auditar_usuarios_roles
  AFTER INSERT OR UPDATE OR DELETE ON public.usuarios_roles
  FOR EACH ROW EXECUTE FUNCTION public.auditar_configuracion();
