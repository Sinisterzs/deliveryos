import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Info,
  Layers,
  Pizza,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import { APP_NAME } from '@/config/constants';
import { env } from '@/config/env';
import { useDocumentMeta } from '@/lib/seo';

const FEATURES = [
  {
    icon: Pizza,
    title: 'Cardápio e Pizza Personalizável',
    description:
      'Tamanhos configuráveis, combinação de sabores salgados e doces, bordas recheadas, adicionais e atualização instantânea de preço.',
  },
  {
    icon: Clock,
    title: 'Painel de Pedidos em Tempo Real',
    description:
      'Quadro operacional com acompanhamento de status, alertas sonoros, confirmação de pagamento e histórico completo do estabelecimento.',
  },
  {
    icon: Truck,
    title: 'Entregas, Horários e Promoções',
    description:
      'Taxas por bairro, tempo estimado, controle de abertura da loja, combos promocionais e cupons de desconto validados no servidor.',
  },
  {
    icon: Layers,
    title: 'Multi-Loja com Isolamento de Dados',
    description:
      'Cada estabelecimento opera com seu próprio cardápio, identidade visual, equipe e permissões isoladas por perfil de acesso.',
  },
];

export function LandingPage() {
  useDocumentMeta({
    title: `${APP_NAME} — Seu delivery, sua marca, seus clientes`,
    description:
      'Plataforma SaaS multi-tenant de delivery próprio para restaurantes e pizzarias. Conheça o ambiente demonstrativo.',
  });

  const demoStorePath = `/loja/${env.VITE_DEFAULT_TENANT_SLUG}`;

  return (
    <div className="flex min-h-screen flex-col bg-[#0c0c0e] text-[#f8f5f0]">
      <header className="border-b border-[#24242b] bg-[#0c0c0e]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#dc2626] text-sm font-bold text-white">
              D
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                {APP_NAME}
              </span>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                Ambiente Demonstrativo
              </span>
            </div>
          </div>

          <Link
            to="/login"
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#2c2c35] bg-[#16161b] px-3.5 py-2 text-xs font-semibold text-white transition hover:border-[#dc2626]"
          >
            <Store className="h-3.5 w-3.5 text-[#dc2626]" />
            <span>Área do estabelecimento</span>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dc2626]/30 bg-[#dc2626]/10 px-3 py-1 text-xs font-medium text-red-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Plataforma de Delivery Próprio
            </span>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
              Seu delivery, sua marca, seus clientes.
            </h1>

            <p className="mt-5 text-base leading-relaxed text-[#a1a1aa] sm:text-lg">
              O {APP_NAME} reúne loja online personalizada, montagem visual de
              pizzas e gestão completa de pedidos em um só lugar — sem
              intermediários entre o seu restaurante e o seu cliente.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to={demoStorePath}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#dc2626] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#b91c1c]"
              >
                <span>Conhecer cardápio demonstrativo</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to="/login"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#2c2c35] bg-[#16161b] px-6 py-3 text-sm font-semibold text-white transition hover:border-[#dc2626]"
              >
                <Store className="h-4 w-4 text-[#a1a1aa]" />
                <span>Área do estabelecimento</span>
              </Link>
            </div>
          </div>

          <div
            role="note"
            className="mt-10 flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200 sm:text-sm"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p>
              <strong>Ambiente demonstrativo:</strong> os estabelecimentos,
              produtos, preços e bairros exibidos nesta demonstração são
              fictícios. O recebimento de pedidos reais permanece desabilitado.
            </p>
          </div>
        </section>

        <section
          aria-labelledby="features-heading"
          className="border-t border-[#24242b] bg-[#111115] py-14 sm:py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2
                id="features-heading"
                className="text-xl font-bold tracking-tight text-white sm:text-2xl"
              >
                Estrutura completa para operação de delivery
              </h2>
              <p className="mt-2 text-sm text-[#a1a1aa]">
                Recursos projetados para dar autonomia ao restaurante do pedido à
                entrega.
              </p>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className="rounded-xl border border-[#24242b] bg-[#16161b] p-5 transition hover:border-[#34343f]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#dc2626]/15 text-[#ef4444]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 text-base font-semibold text-white">
                      {feature.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#a1a1aa]">
                      {feature.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#24242b] bg-[#0c0c0e]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-[#a1a1aa] sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">{APP_NAME}</span>
            <span>•</span>
            <span>Plataforma demonstrativa de delivery próprio</span>
          </div>
          <nav aria-label="Links institucionais" className="flex gap-5">
            <Link to="/privacidade" className="hover:text-white">
              Política de Privacidade
            </Link>
            <Link to="/termos" className="hover:text-white">
              Termos de Uso
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
