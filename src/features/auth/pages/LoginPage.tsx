import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, ShieldCheck } from 'lucide-react';
import { APP_NAME } from '@/config/constants';
import { env } from '@/config/env';
import { useAuth } from '@/features/auth/auth-context';
import { resolvePostLoginPath } from '@/features/auth/post-login';

const loginSchema = z.object({
  email: z.email('Informe um e-mail válido'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    user,
    profile,
    memberships,
    isLoading,
    signInWithPassword,
    isConfigured,
  } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const redirectParam = searchParams.get('redirect');

  useEffect(() => {
    if (!isLoading && user && !isSubmitting) {
      navigate(
        resolvePostLoginPath({ redirectParam, profile, memberships }),
        { replace: true },
      );
    }
  }, [isLoading, user, isSubmitting, redirectParam, profile, memberships, navigate]);

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    try {
      const details = await signInWithPassword(values.email, values.password);
      navigate(
        resolvePostLoginPath({
          redirectParam,
          profile: details.profile,
          memberships: details.memberships,
        }),
        { replace: true },
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Não foi possível entrar.',
      );
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#121212] px-4 text-white">
      <div className="w-full max-w-md rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E52535] text-white">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              Acesso Administrativo
            </h1>
            <p className="text-xs text-[#A3A3A3]">{APP_NAME}</p>
          </div>
        </div>

        {!isConfigured ? (
          <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            Conexão com o banco de dados ainda não configurada neste ambiente.
          </div>
        ) : null}

        {submitError ? (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-[#E52535]/40 bg-[#E52535]/10 p-3 text-xs text-red-200"
          >
            {submitError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-[#A3A3A3]"
            >
              E-mail
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="mt-1 min-h-[42px] w-full rounded-lg border border-[#2C2C2C] bg-[#121212] px-3 text-sm text-white focus:border-[#E52535] focus:outline-none"
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-[#E52535]">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-[#A3A3A3]"
            >
              Senha
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              {...register('password')}
              className="mt-1 min-h-[42px] w-full rounded-lg border border-[#2C2C2C] bg-[#121212] px-3 text-sm text-white focus:border-[#E52535] focus:outline-none"
            />
            {errors.password ? (
              <p className="mt-1 text-xs text-[#E52535]">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <div className="text-right text-xs">
            <Link to="/recuperar-senha" className="text-[#A3A3A3] hover:text-white">
              Esqueci minha senha
            </Link>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !isConfigured}
            className="min-h-[44px] w-full rounded-lg bg-[#E52535] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#C81E2D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-[#2C2C2C] pt-4 text-xs text-[#A3A3A3]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#E52535]" />
            Acesso seguro
          </span>
          <Link
            to={`/loja/${env.VITE_DEFAULT_TENANT_SLUG}`}
            className="hover:text-white"
          >
            Voltar à loja
          </Link>
        </div>
      </div>
    </main>
  );
}
