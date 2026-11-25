import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0c0c0e] px-6 text-center text-[#f8f5f0]">
      <p className="font-mono text-xs uppercase tracking-widest text-[#dc2626]">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Página não encontrada</h1>
      <p className="mt-2 max-w-md text-sm text-[#a1a1aa]">
        O endereço acessado não existe ou foi movido.
      </p>
      <Link
        to="/loja/campos-pizza"
        className="mt-6 rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#b91c1c]"
      >
        Ir para Campos Pizza
      </Link>
    </main>
  );
}
