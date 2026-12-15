import type { ReactNode } from 'react';
import { IndicadorSync, type PropsIndicadorSync } from '../componentes/IndicadorSync/IndicadorSync';

export interface PropsAppLayout {
  readonly titulo: string;
  readonly sync: PropsIndicadorSync;
  readonly children: ReactNode;
}

export function AppLayout({ titulo, sync, children }: PropsAppLayout): JSX.Element {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <h1 className="text-base font-bold text-teal-800">{titulo}</h1>
          <IndicadorSync {...sync} />
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4">{children}</main>
    </div>
  );
}
