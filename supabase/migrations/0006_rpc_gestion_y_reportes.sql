-- ============================================================================
-- T10: RPCs de sesión multi-colegio, ciclo de vida de instrumentos y reportes ADMIN
-- ============================================================================

CREATE OR REPLACE FUNCTION public.validar_escala_continua_sql(
  p_escala_id UUID,
  p_min NUMERIC(10,2),
  p_max NUMERIC(10,2)
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_niveles RECORD;
  v_contador INT := 0;
  v_prev_sup NUMERIC(10,2) := NULL;
BEGIN
  IF p_min IS NULL OR p_max IS NULL OR p_min >= p_max THEN
    RETURN false;
  END IF;

  FOR v_niveles IN
    SELECT limite_inferior, limite_superior
    FROM public.niveles_logro
    WHERE escala_id = p_escala_id
    ORDER BY orden ASC
  LOOP
    v_contador := v_contador + 1;

    IF v_niveles.limite_inferior >= v_niveles.limite_superior THEN
      RETURN false;
    END IF;

    IF v_contador = 1 THEN
      IF v_niveles.limite_inferior <> p_min THEN
        RETURN false;
      END IF;
    ELSE
      IF v_niveles.limite_inferior <> v_prev_sup THEN
        RETURN false;
      END IF;
    END IF;

    v_prev_sup := v_niveles.limite_superior;
  END LOOP;

  IF v_contador < 2 OR v_prev_sup <> p_max THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.aceptar_invitacion(p_membresia_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.usuarios_roles
  SET estado = 'ACTIVA'
  WHERE id = p_membresia_id
    AND usuario_id = (SELECT auth.uid())
    AND estado = 'PENDIENTE';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitación no encontrada o ya procesada'
      USING ERRCODE = 'check_violation';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.seleccionar_institucion_activa(p_institucion_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.usuarios_roles ur
    WHERE ur.institucion_id = p_institucion_id
      AND ur.usuario_id = (SELECT auth.uid())
      AND ur.estado = 'ACTIVA'
  ) THEN
    RAISE EXCEPTION 'No posee membresía activa en la institución seleccionada'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE auth.users
  SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('institucion_activa_id', p_institucion_id::text)
  WHERE id = (SELECT auth.uid());
END;
$$;

CREATE OR REPLACE FUNCTION public.publicar_instrumento(p_instrumento_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ins public.instrumentos%ROWTYPE;
  v_escala public.escalas_logro%ROWTYPE;
  v_cant_items INT;
  v_cant_valores INT;
  v_dom_min NUMERIC(10,2);
  v_dom_max NUMERIC(10,2);
BEGIN
  SELECT * INTO v_ins FROM public.instrumentos WHERE id = p_instrumento_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instrumento no encontrado' USING ERRCODE = 'no_data_found';
  END IF;

  IF NOT public.es_admin(v_ins.institucion_id) THEN
    RAISE EXCEPTION 'Permiso denegado: solo ADMIN puede publicar instrumentos'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_ins.estado <> 'BORRADOR' THEN
    RAISE EXCEPTION 'Solo se pueden publicar instrumentos en BORRADOR'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*)::int INTO v_cant_items
  FROM public.items_criterios
  WHERE instrumento_id = p_instrumento_id;

  IF v_cant_items < 1 THEN
    RAISE EXCEPTION 'El instrumento debe tener al menos una pregunta o criterio'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_escala
  FROM public.escalas_logro
  WHERE instrumento_id = p_instrumento_id;

  IF NOT FOUND OR v_escala.invalida THEN
    RAISE EXCEPTION 'La escala de logro no existe o fue invalidada por un cambio de dominio'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_ins.tipo_motor = 'ITEMS' THEN
    SELECT count(*)::int INTO v_cant_valores
    FROM public.valores_item
    WHERE instrumento_id = p_instrumento_id
      AND valor IN ('CORRECTA', 'INCORRECTA', 'OMITIDA');

    IF v_cant_valores < 3 THEN
      RAISE EXCEPTION 'Faltan símbolos requeridos (CORRECTA, INCORRECTA, OMITIDA) en el instrumento'
        USING ERRCODE = 'check_violation';
    END IF;

    IF v_ins.permite_parcial AND NOT EXISTS (
      SELECT 1 FROM public.valores_item WHERE instrumento_id = p_instrumento_id AND valor = 'PARCIAL'
    ) THEN
      RAISE EXCEPTION 'Falta configurar el símbolo PARCIAL cuando permite_parcial = true'
        USING ERRCODE = 'check_violation';
    END IF;

    v_dom_min := 0.00;
    SELECT sum(puntaje_maximo) INTO v_dom_max
    FROM public.items_criterios
    WHERE instrumento_id = p_instrumento_id;
  ELSE
    SELECT count(*)::int, min(peso), max(peso)
    INTO v_cant_valores, v_dom_min, v_dom_max
    FROM public.valores_rubrica
    WHERE instrumento_id = p_instrumento_id;

    IF v_cant_valores < 2 OR v_dom_min >= v_dom_max THEN
      RAISE EXCEPTION 'La escala literal debe tener al menos 2 valores con pesos distintos'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NOT public.validar_escala_continua_sql(v_escala.id, v_dom_min, v_dom_max) THEN
    RAISE EXCEPTION 'Los rangos de la escala de logro tienen huecos, solapamientos o no cubren el dominio [%, %]', v_dom_min, v_dom_max
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.instrumentos
  SET estado = 'PUBLICADO'
  WHERE id = p_instrumento_id;

  INSERT INTO public.evaluaciones_aula (institucion_id, instrumento_id, aula_id)
  SELECT v_ins.institucion_id, v_ins.id, a.id
  FROM public.aulas a
  JOIN public.instrumentos_grados ig
    ON ig.institucion_id = a.institucion_id AND ig.grado_id = a.grado_id
  WHERE ig.instrumento_id = v_ins.id
    AND a.periodo_id = v_ins.periodo_id
    AND a.archivado = false
  ON CONFLICT (instrumento_id, aula_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.cerrar_instrumento(p_instrumento_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inst_id UUID;
BEGIN
  SELECT institucion_id INTO v_inst_id FROM public.instrumentos WHERE id = p_instrumento_id;
  IF NOT public.es_admin(v_inst_id) THEN
    RAISE EXCEPTION 'Permiso denegado' USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.instrumentos
  SET estado = 'CERRADO'
  WHERE id = p_instrumento_id AND estado = 'PUBLICADO';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solo se puede cerrar un instrumento PUBLICADO'
      USING ERRCODE = 'check_violation';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.reabrir_instrumento(p_instrumento_id UUID, p_motivo TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inst_id UUID;
BEGIN
  SELECT institucion_id INTO v_inst_id FROM public.instrumentos WHERE id = p_instrumento_id;
  IF NOT public.es_admin(v_inst_id) THEN
    RAISE EXCEPTION 'Permiso denegado' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_motivo IS NULL OR btrim(p_motivo) = '' THEN
    RAISE EXCEPTION 'El motivo de reapertura es obligatorio para auditoría'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.instrumentos
  SET estado = 'PUBLICADO'
  WHERE id = p_instrumento_id AND estado = 'CERRADO';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solo se puede reabrir un instrumento CERRADO'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.auditoria (institucion_id, tabla, registro_id, accion, usuario_id, motivo)
  VALUES (v_inst_id, 'instrumentos', p_instrumento_id, 'REABRIR', (SELECT auth.uid()), btrim(p_motivo));
END;
$$;

CREATE OR REPLACE FUNCTION public.duplicar_instrumento(p_instrumento_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orig public.instrumentos%ROWTYPE;
  v_nuevo_id UUID;
  v_nueva_escala_id UUID;
  v_escala_orig public.escalas_logro%ROWTYPE;
  v_agr RECORD;
  v_nuevo_agr_id UUID;
BEGIN
  SELECT * INTO v_orig FROM public.instrumentos WHERE id = p_instrumento_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instrumento origen no encontrado' USING ERRCODE = 'no_data_found';
  END IF;

  IF NOT public.es_admin(v_orig.institucion_id) THEN
    RAISE EXCEPTION 'Permiso denegado' USING ERRCODE = 'insufficient_privilege';
  END IF;

  INSERT INTO public.instrumentos (
    institucion_id, periodo_id, nivel_id, area_id, nombre, competencia,
    tipo_motor, permite_parcial, peso_parcial, umbral_critico, estado,
    version_estructura, instrumento_origen_id
  ) VALUES (
    v_orig.institucion_id, v_orig.periodo_id, v_orig.nivel_id, v_orig.area_id,
    v_orig.nombre || ' (Nueva versión)', v_orig.competencia,
    v_orig.tipo_motor, v_orig.permite_parcial, v_orig.peso_parcial, v_orig.umbral_critico,
    'BORRADOR', 1, v_orig.id
  ) RETURNING id INTO v_nuevo_id;

  INSERT INTO public.instrumentos_grados (institucion_id, instrumento_id, grado_id)
  SELECT institucion_id, v_nuevo_id, grado_id
  FROM public.instrumentos_grados
  WHERE instrumento_id = v_orig.id;

  -- Clonar ítems sin agrupador
  INSERT INTO public.items_criterios (institucion_id, instrumento_id, agrupador_id, codigo, descripcion, puntaje_maximo, orden)
  SELECT institucion_id, v_nuevo_id, NULL, codigo, descripcion, puntaje_maximo, orden
  FROM public.items_criterios
  WHERE instrumento_id = v_orig.id AND agrupador_id IS NULL;

  -- Clonar agrupadores e ítems asociados
  FOR v_agr IN
    SELECT * FROM public.agrupadores WHERE instrumento_id = v_orig.id ORDER BY orden ASC
  LOOP
    INSERT INTO public.agrupadores (institucion_id, instrumento_id, tipo, nombre, orden)
    VALUES (v_agr.institucion_id, v_nuevo_id, v_agr.tipo, v_agr.nombre, v_agr.orden)
    RETURNING id INTO v_nuevo_agr_id;

    INSERT INTO public.items_criterios (institucion_id, instrumento_id, agrupador_id, codigo, descripcion, puntaje_maximo, orden)
    SELECT institucion_id, v_nuevo_id, v_nuevo_agr_id, codigo, descripcion, puntaje_maximo, orden
    FROM public.items_criterios
    WHERE instrumento_id = v_orig.id AND agrupador_id = v_agr.id;
  END LOOP;

  INSERT INTO public.valores_item (institucion_id, instrumento_id, valor, etiqueta, simbolo, alias_captura, color)
  SELECT institucion_id, v_nuevo_id, valor, etiqueta, simbolo, alias_captura, color
  FROM public.valores_item
  WHERE instrumento_id = v_orig.id;

  INSERT INTO public.valores_rubrica (institucion_id, instrumento_id, codigo, etiqueta, peso, color, orden)
  SELECT institucion_id, v_nuevo_id, codigo, etiqueta, peso, color, orden
  FROM public.valores_rubrica
  WHERE instrumento_id = v_orig.id;

  SELECT * INTO v_escala_orig FROM public.escalas_logro WHERE instrumento_id = v_orig.id;
  IF FOUND THEN
    INSERT INTO public.escalas_logro (institucion_id, instrumento_id, nombre, tipo_motor, es_plantilla, invalida)
    VALUES (v_escala_orig.institucion_id, v_nuevo_id, v_escala_orig.nombre, v_escala_orig.tipo_motor, false, v_escala_orig.invalida)
    RETURNING id INTO v_nueva_escala_id;

    INSERT INTO public.niveles_logro (institucion_id, escala_id, orden, nombre, abreviatura, color, limite_inferior, limite_superior)
    SELECT institucion_id, v_nueva_escala_id, orden, nombre, abreviatura, color, limite_inferior, limite_superior
    FROM public.niveles_logro
    WHERE escala_id = v_escala_orig.id;
  END IF;

  RETURN v_nuevo_id;
END;
$$;

-- RPCs exclusivos de reportes ADMIN (RF-11.3, RF-11.4, RF-11.5, RF-11.7)
CREATE OR REPLACE FUNCTION public.obtener_comparativo_admin(
  p_institucion_id UUID,
  p_instrumento_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
  v_resultado JSONB;
BEGIN
  IF NOT public.es_admin(p_institucion_id) THEN
    RAISE EXCEPTION 'Permiso denegado: los reportes comparativos son exclusivos para ADMIN'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT jsonb_build_object(
    'instrumento_id', p_instrumento_id,
    'evaluaciones', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'evaluacion_aula_id', ea.id,
            'aula_id', a.id,
            'grado_id', a.grado_id,
            'seccion', a.seccion
          )
          ORDER BY a.seccion ASC
        )
        FROM public.evaluaciones_aula ea
        JOIN public.aulas a ON a.id = ea.aula_id
        WHERE ea.institucion_id = p_institucion_id
          AND ea.instrumento_id = p_instrumento_id
      ),
      '[]'::jsonb
    )
  ) INTO v_resultado;

  RETURN v_resultado;
END;
$$;

CREATE OR REPLACE FUNCTION public.obtener_consolidado_admin(
  p_institucion_id UUID,
  p_periodo_id UUID DEFAULT NULL,
  p_nivel_id UUID DEFAULT NULL,
  p_area_id UUID DEFAULT NULL,
  p_grado_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
  v_resultado JSONB;
BEGIN
  IF NOT public.es_admin(p_institucion_id) THEN
    RAISE EXCEPTION 'Permiso denegado: los consolidados institucionales son exclusivos para ADMIN'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'evaluacion_aula_id', ea.id,
        'instrumento_id', ins.id,
        'aula_id', a.id,
        'grado_id', a.grado_id,
        'seccion', a.seccion,
        'area_id', ins.area_id,
        'nivel_id', ins.nivel_id,
        'periodo_id', ins.periodo_id
      )
    ),
    '[]'::jsonb
  ) INTO v_resultado
  FROM public.evaluaciones_aula ea
  JOIN public.instrumentos ins ON ins.id = ea.instrumento_id
  JOIN public.aulas a ON a.id = ea.aula_id
  WHERE ea.institucion_id = p_institucion_id
    AND (p_periodo_id IS NULL OR ins.periodo_id = p_periodo_id)
    AND (p_nivel_id IS NULL OR ins.nivel_id = p_nivel_id)
    AND (p_area_id IS NULL OR ins.area_id = p_area_id)
    AND (p_grado_id IS NULL OR a.grado_id = p_grado_id);

  RETURN v_resultado;
END;
$$;
