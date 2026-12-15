import { useState, type FormEvent } from 'react';

export interface PropsLoginPage {
  readonly onIniciarSesion?: (email: string, password: string) => void;
}

export function LoginPage({ onIniciarSesion }: PropsLoginPage): JSX.Element {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const manejarEnvio = (evento: FormEvent<HTMLFormElement>): void => {
    evento.preventDefault();
    if (email.trim().length === 0 || password.length === 0) return;
    onIniciarSesion?.(email.trim(), password);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Iniciar sesión en Mapcolor</h1>
        <form onSubmit={manejarEnvio} className="mt-4 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
              Correo electrónico
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
              Contraseña
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Ingresar
          </button>
        </form>
      </section>
    </main>
  );
}
