export function AppBase(): JSX.Element {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-4 py-12">
      <header className="rounded-xl border border-teal-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
          PWA Offline-First · CNEB Perú
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Mapcolor</h1>
        <p className="mt-2 text-sm text-slate-600">
          Gestión y análisis de mapas de calor para evaluaciones diagnósticas y calificaciones.
        </p>
      </header>
    </main>
  );
}
