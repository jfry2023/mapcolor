-- Semilla local de demostración para entorno de desarrollo Supabase
DO $$
DECLARE
  v_inst_demo UUID := '00000000-0000-4000-8000-000000000001';
BEGIN
  INSERT INTO public.instituciones (id, nombre, codigo_modular)
  VALUES (v_inst_demo, 'IE Demostración Mapcolor', '0000001')
  ON CONFLICT (id) DO NOTHING;

  PERFORM public.sembrar_plantillas_institucion(v_inst_demo);
END
$$;
