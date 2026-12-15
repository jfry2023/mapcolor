-- ============================================================================
-- T11: RPC de SyncQueue aplicar_mutaciones (idempotente, LWW y guardia de reloj)
-- ============================================================================

CREATE OR REPLACE FUNCTION public._mutacion_ya_aplicada(p_mutacion_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.mutaciones_aplicadas ma
    WHERE ma.client_mutation_id = p_mutacion_id
  );
$$;

CREATE OR REPLACE FUNCTION public._registrar_mutacion_y_auditoria_sync(
  p_mutacion_id UUID,
  p_institucion_id UUID,
  p_evaluacion_aula_id UUID,
  p_resultado TEXT,
  p_auditar_accion TEXT DEFAULT NULL,
  p_auditar_registro_id UUID DEFAULT NULL,
  p_auditar_detalle JSONB DEFAULT NULL,
  p_auditar_motivo TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.mutaciones_aplicadas (
    client_mutation_id, institucion_id, evaluacion_aula_id, usuario_id, resultado
  ) VALUES (
    p_mutacion_id, p_institucion_id, p_evaluacion_aula_id, (SELECT auth.uid()), p_resultado
  ) ON CONFLICT (client_mutation_id) DO NOTHING;

  IF p_auditar_accion IS NOT NULL AND p_auditar_registro_id IS NOT NULL THEN
    INSERT INTO public.auditoria (
      institucion_id, tabla, registro_id, accion, usuario_id, despues, motivo
    ) VALUES (
      p_institucion_id, 'respuestas_estudiantes', p_auditar_registro_id,
      p_auditar_accion, (SELECT auth.uid()), p_auditar_detalle, p_auditar_motivo
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._diagnosticar_mutacion(
  p_evaluacion_id UUID,
  p_matricula_id UUID,
  p_item_id UUID,
  p_valor_item public.valor_item,
  p_valor_rubrica_id UUID,
  OUT o_institucion_id UUID,
  OUT o_motivo_rechazo TEXT,
  OUT o_es_retirado BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_aula_id UUID;
  v_ins_id UUID;
  v_area_id UUID;
  v_estado_ins public.estado_instrumento;
  v_tipo_motor public.tipo_motor;
  v_permite_parcial BOOLEAN;
  v_estado_mat public.estado_matricula;
BEGIN
  o_motivo_rechazo := NULL;
  o_es_retirado := false;

  SELECT ea.institucion_id, ea.aula_id, ea.instrumento_id,
         ins.area_id, ins.estado, ins.tipo_motor, ins.permite_parcial
  INTO o_institucion_id, v_aula_id, v_ins_id,
       v_area_id, v_estado_ins, v_tipo_motor, v_permite_parcial
  FROM public.evaluaciones_aula ea
  JOIN public.instrumentos ins
    ON ins.institucion_id = ea.institucion_id AND ins.id = ea.instrumento_id
  WHERE ea.id = p_evaluacion_id;

  IF NOT FOUND OR NOT public.es_docente(o_institucion_id) THEN
    o_motivo_rechazo := 'SIN_ASIGNACION';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.docentes_aulas da
    WHERE da.institucion_id = o_institucion_id
      AND da.aula_id = v_aula_id
      AND da.docente_id = (SELECT auth.uid())
      AND (da.area_id IS NULL OR da.area_id = v_area_id)
  ) THEN
    o_motivo_rechazo := 'SIN_ASIGNACION';
    RETURN;
  END IF;

  IF v_estado_ins <> 'PUBLICADO' THEN
    o_motivo_rechazo := 'INSTRUMENTO_CERRADO';
    RETURN;
  END IF;

  SELECT m.estado INTO v_estado_mat
  FROM public.matriculas m
  WHERE m.id = p_matricula_id
    AND m.institucion_id = o_institucion_id
    AND m.aula_id = v_aula_id;

  IF NOT FOUND THEN
    o_motivo_rechazo := 'ESTUDIANTE_INVALIDO';
    RETURN;
  END IF;

  o_es_retirado := (v_estado_mat = 'RETIRADO');

  IF NOT EXISTS (
    SELECT 1
    FROM public.items_criterios ic
    WHERE ic.id = p_item_id
      AND ic.institucion_id = o_institucion_id
      AND ic.instrumento_id = v_ins_id
  ) THEN
    o_motivo_rechazo := 'VALOR_INVALIDO';
    RETURN;
  END IF;

  IF p_valor_item IS NOT NULL AND p_valor_rubrica_id IS NOT NULL THEN
    o_motivo_rechazo := 'VALOR_INVALIDO';
    RETURN;
  END IF;

  IF v_tipo_motor = 'ITEMS' THEN
    IF p_valor_rubrica_id IS NOT NULL THEN
      o_motivo_rechazo := 'VALOR_INVALIDO';
      RETURN;
    END IF;
    IF p_valor_item = 'PARCIAL' AND NOT v_permite_parcial THEN
      o_motivo_rechazo := 'VALOR_INVALIDO';
      RETURN;
    END IF;
  ELSE
    IF p_valor_item IS NOT NULL THEN
      o_motivo_rechazo := 'VALOR_INVALIDO';
      RETURN;
    END IF;
    IF p_valor_rubrica_id IS NOT NULL AND NOT EXISTS (
      SELECT 1
      FROM public.valores_rubrica vr
      WHERE vr.id = p_valor_rubrica_id
        AND vr.instrumento_id = v_ins_id
    ) THEN
      o_motivo_rechazo := 'VALOR_INVALIDO';
      RETURN;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.aplicar_mutaciones(p_lote JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_elem JSONB;
  v_mut_id UUID;
  v_eval_id UUID;
  v_mat_id UUID;
  v_item_id UUID;
  v_valor_item public.valor_item;
  v_valor_rubrica_id UUID;
  v_client_ts TIMESTAMPTZ;
  v_ts_efectivo TIMESTAMPTZ;
  v_dispositivo TEXT;
  v_inst_id UUID;
  v_motivo TEXT;
  v_es_retirado BOOLEAN;
  v_filas INT;
  v_resp_id UUID;
  v_resultados JSONB := '[]'::jsonb;
BEGIN
  IF p_lote IS NULL OR jsonb_typeof(p_lote) <> 'array' THEN
    RAISE EXCEPTION 'El lote de mutaciones debe ser un arreglo JSON'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  FOR v_elem IN SELECT value FROM jsonb_array_elements(p_lote)
  LOOP
    v_mut_id := (v_elem ->> 'client_mutation_id')::uuid;
    v_eval_id := (v_elem ->> 'evaluacion_aula_id')::uuid;
    v_mat_id := (v_elem ->> 'matricula_id')::uuid;
    v_item_id := (v_elem ->> 'item_criterio_id')::uuid;
    v_client_ts := (v_elem ->> 'client_updated_at')::timestamptz;
    v_dispositivo := COALESCE(NULLIF(btrim(v_elem ->> 'dispositivo_id'), ''), 'desconocido');

    -- 1. Idempotencia estricta (RF-8.4, CL-11)
    IF public._mutacion_ya_aplicada(v_mut_id) THEN
      v_resultados := v_resultados || jsonb_build_array(
        jsonb_build_object('client_mutation_id', v_mut_id, 'estado', 'DUPLICADA', 'motivo', NULL)
      );
      CONTINUE;
    END IF;

    -- 2. Guardia contra reloj de dispositivo adelantado > 5 min (RF-8.6, CL-12)
    IF v_client_ts > (now() + interval '5 minutes') THEN
      v_resultados := v_resultados || jsonb_build_array(
        jsonb_build_object('client_mutation_id', v_mut_id, 'estado', 'RELOJ_ADELANTADO', 'motivo', NULL)
      );
      CONTINUE;
    END IF;

    v_ts_efectivo := LEAST(v_client_ts, now());

    BEGIN
      v_valor_item := NULLIF(v_elem ->> 'valor_item', '')::public.valor_item;
      v_valor_rubrica_id := NULLIF(v_elem ->> 'valor_rubrica_id', '')::uuid;

      SELECT o_institucion_id, o_motivo_rechazo, o_es_retirado
      INTO v_inst_id, v_motivo, v_es_retirado
      FROM public._diagnosticar_mutacion(v_eval_id, v_mat_id, v_item_id, v_valor_item, v_valor_rubrica_id);

      IF v_motivo IS NOT NULL THEN
        v_resultados := v_resultados || jsonb_build_array(
          jsonb_build_object('client_mutation_id', v_mut_id, 'estado', 'RECHAZADA', 'motivo', v_motivo)
        );
        CONTINUE;
      END IF;

      -- 3. Upsert bajo SECURITY INVOKER (RLS activo) con LWW + desempate lexicográfico
      INSERT INTO public.respuestas_estudiantes (
        institucion_id, evaluacion_aula_id, matricula_id, item_criterio_id,
        valor_item, valor_rubrica_id, client_mutation_id, client_updated_at,
        actualizado_por, dispositivo_id
      ) VALUES (
        v_inst_id, v_eval_id, v_mat_id, v_item_id,
        v_valor_item, v_valor_rubrica_id, v_mut_id, v_ts_efectivo,
        (SELECT auth.uid()), v_dispositivo
      )
      ON CONFLICT (evaluacion_aula_id, matricula_id, item_criterio_id) DO UPDATE
        SET valor_item = EXCLUDED.valor_item,
            valor_rubrica_id = EXCLUDED.valor_rubrica_id,
            client_mutation_id = EXCLUDED.client_mutation_id,
            client_updated_at = EXCLUDED.client_updated_at,
            actualizado_por = EXCLUDED.actualizado_por,
            dispositivo_id = EXCLUDED.dispositivo_id,
            actualizado_en = now()
        WHERE (
          public.respuestas_estudiantes.client_updated_at,
          public.respuestas_estudiantes.client_mutation_id::text
        ) < (
          EXCLUDED.client_updated_at,
          EXCLUDED.client_mutation_id::text
        )
      RETURNING id INTO v_resp_id;

      GET DIAGNOSTICS v_filas = ROW_COUNT;

      IF v_filas > 0 THEN
        PERFORM public._registrar_mutacion_y_auditoria_sync(
          v_mut_id,
          v_inst_id,
          v_eval_id,
          'APLICADA',
          CASE WHEN v_es_retirado THEN 'HISTORICO_RETIRADO_OFFLINE' ELSE NULL END,
          v_resp_id,
          v_elem,
          CASE WHEN v_es_retirado THEN 'Respuesta offline conservada para matrícula en estado RETIRADO' ELSE NULL END
        );

        v_resultados := v_resultados || jsonb_build_array(
          jsonb_build_object('client_mutation_id', v_mut_id, 'estado', 'APLICADA', 'motivo', NULL)
        );
      ELSE
        SELECT id INTO v_resp_id
        FROM public.respuestas_estudiantes
        WHERE evaluacion_aula_id = v_eval_id
          AND matricula_id = v_mat_id
          AND item_criterio_id = v_item_id;

        PERFORM public._registrar_mutacion_y_auditoria_sync(
          v_mut_id,
          v_inst_id,
          v_eval_id,
          'DESCARTADA_LWW',
          'DESCARTADA_LWW',
          v_resp_id,
          v_elem,
          'Descartada por marca de tiempo más reciente en la misma celda'
        );

        v_resultados := v_resultados || jsonb_build_array(
          jsonb_build_object('client_mutation_id', v_mut_id, 'estado', 'DESCARTADA_LWW', 'motivo', NULL)
        );
      END IF;

    EXCEPTION
      WHEN insufficient_privilege THEN
        v_resultados := v_resultados || jsonb_build_array(
          jsonb_build_object('client_mutation_id', v_mut_id, 'estado', 'RECHAZADA', 'motivo', 'SIN_ASIGNACION')
        );
      WHEN invalid_text_representation OR check_violation OR foreign_key_violation THEN
        v_resultados := v_resultados || jsonb_build_array(
          jsonb_build_object('client_mutation_id', v_mut_id, 'estado', 'RECHAZADA', 'motivo', 'VALOR_INVALIDO')
        );
    END;
  END LOOP;

  RETURN v_resultados;
END;
$$;
