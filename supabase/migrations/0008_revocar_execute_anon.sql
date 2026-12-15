-- ============================================================================
-- Endurecimiento de seguridad: revocar EXECUTE a PUBLIC y anon (RNF-6)
-- ============================================================================

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.institucion_activa_jwt(),
  public.tiene_membresia_visible(UUID),
  public.es_miembro_activo(UUID),
  public.es_admin(UUID),
  public.es_docente(UUID),
  public.comparte_institucion_activa(UUID),
  public.docente_tiene_aula(UUID),
  public.docente_tiene_estudiante(UUID),
  public.docente_tiene_evaluacion(UUID),
  public.docente_tiene_instrumento(UUID),
  public.docente_tiene_escala(UUID),
  public.evaluacion_abierta(UUID),
  public.matricula_pertenece_evaluacion(UUID, UUID),
  public.aceptar_invitacion(UUID),
  public.seleccionar_institucion_activa(UUID),
  public.publicar_instrumento(UUID),
  public.cerrar_instrumento(UUID),
  public.reabrir_instrumento(UUID, TEXT),
  public.duplicar_instrumento(UUID),
  public.obtener_comparativo_admin(UUID, UUID),
  public.obtener_consolidado_admin(UUID, UUID, UUID, UUID, UUID),
  public.aplicar_mutaciones(JSONB),
  public._mutacion_ya_aplicada(UUID),
  public._diagnosticar_mutacion(UUID, UUID, UUID, public.valor_item, UUID),
  public._registrar_mutacion_y_auditoria_sync(UUID, UUID, UUID, TEXT, TEXT, UUID, JSONB, TEXT)
TO authenticated;
