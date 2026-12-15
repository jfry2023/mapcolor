-- ============================================================================
-- T12: Semillas editables de escalas MINEDU / CNEB por institución (RF-4.2)
-- Ninguna escala ni umbral está quemado en el código de aplicación.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sembrar_plantillas_institucion(p_institucion_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_esc_items_3 UUID;
  v_esc_items_4 UUID;
  v_esc_rubrica_3 UUID;
  v_esc_rubrica_4 UUID;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.escalas_logro
    WHERE institucion_id = p_institucion_id AND es_plantilla = true
  ) THEN
    RETURN;
  END IF;

  -- 1. Plantilla Motor A — 3 niveles diagnósticos MINEDU (en % del puntaje máximo 0..100)
  INSERT INTO public.escalas_logro (institucion_id, instrumento_id, nombre, tipo_motor, es_plantilla)
  VALUES (p_institucion_id, NULL, 'Diagnóstica MINEDU — 3 niveles (Inicio, Proceso, Logrado)', 'ITEMS', true)
  RETURNING id INTO v_esc_items_3;

  INSERT INTO public.niveles_logro (institucion_id, escala_id, orden, nombre, abreviatura, color, limite_inferior, limite_superior) VALUES
    (p_institucion_id, v_esc_items_3, 1, 'Inicio', 'I', '#EF4444', 0.00, 55.00),
    (p_institucion_id, v_esc_items_3, 2, 'Proceso', 'P', '#FACC15', 55.00, 85.00),
    (p_institucion_id, v_esc_items_3, 3, 'Logrado', 'L', '#22C55E', 85.00, 100.00);

  -- 2. Plantilla Motor A — 4 niveles CNEB (en % del puntaje máximo 0..100)
  INSERT INTO public.escalas_logro (institucion_id, instrumento_id, nombre, tipo_motor, es_plantilla)
  VALUES (p_institucion_id, NULL, 'CNEB — 4 niveles (Inicio, Proceso, Logrado, Destacado)', 'ITEMS', true)
  RETURNING id INTO v_esc_items_4;

  INSERT INTO public.niveles_logro (institucion_id, escala_id, orden, nombre, abreviatura, color, limite_inferior, limite_superior) VALUES
    (p_institucion_id, v_esc_items_4, 1, 'Inicio', 'C', '#EF4444', 0.00, 50.00),
    (p_institucion_id, v_esc_items_4, 2, 'Proceso', 'B', '#FACC15', 50.00, 75.00),
    (p_institucion_id, v_esc_items_4, 3, 'Logrado', 'A', '#22C55E', 75.00, 90.00),
    (p_institucion_id, v_esc_items_4, 4, 'Destacado', 'AD', '#3B82F6', 90.00, 100.00);

  -- 3. Plantilla Motor B — Diagnóstica MINEDU 3 letras (C=1, B=2, A=3 -> dominio [1.00, 3.00])
  INSERT INTO public.escalas_logro (institucion_id, instrumento_id, nombre, tipo_motor, es_plantilla)
  VALUES (p_institucion_id, NULL, 'Rúbrica Diagnóstica MINEDU — 3 letras (C=1, B=2, A=3)', 'RUBRICA_CRITERIOS', true)
  RETURNING id INTO v_esc_rubrica_3;

  INSERT INTO public.niveles_logro (institucion_id, escala_id, orden, nombre, abreviatura, color, limite_inferior, limite_superior) VALUES
    (p_institucion_id, v_esc_rubrica_3, 1, 'Inicio', 'I', '#EF4444', 1.00, 1.50),
    (p_institucion_id, v_esc_rubrica_3, 2, 'Proceso', 'P', '#FACC15', 1.50, 2.50),
    (p_institucion_id, v_esc_rubrica_3, 3, 'Logrado', 'L', '#22C55E', 2.50, 3.00);

  -- 4. Plantilla Motor B — CNEB 4 letras (C=1, B=2, A=3, AD=4 -> dominio [1.00, 4.00])
  INSERT INTO public.escalas_logro (institucion_id, instrumento_id, nombre, tipo_motor, es_plantilla)
  VALUES (p_institucion_id, NULL, 'Rúbrica CNEB — 4 letras (C=1, B=2, A=3, AD=4)', 'RUBRICA_CRITERIOS', true)
  RETURNING id INTO v_esc_rubrica_4;

  INSERT INTO public.niveles_logro (institucion_id, escala_id, orden, nombre, abreviatura, color, limite_inferior, limite_superior) VALUES
    (p_institucion_id, v_esc_rubrica_4, 1, 'En Inicio', 'C', '#EF4444', 1.00, 1.75),
    (p_institucion_id, v_esc_rubrica_4, 2, 'En Proceso', 'B', '#FACC15', 1.75, 2.50),
    (p_institucion_id, v_esc_rubrica_4, 3, 'Logro Esperado', 'A', '#22C55E', 2.50, 3.25),
    (p_institucion_id, v_esc_rubrica_4, 4, 'Logro Destacado', 'AD', '#3B82F6', 3.25, 4.00);
END;
$$;
