import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useDocumentMeta } from '@/lib/seo';

interface LegalDocumentPageProps {
  kind: 'privacy' | 'terms';
}

export function LegalDocumentPage({ kind }: LegalDocumentPageProps) {
  const isPrivacy = kind === 'privacy';

  useDocumentMeta({
    title: isPrivacy
      ? 'Política de Privacidade — DeliveryOS'
      : 'Termos de Uso — DeliveryOS',
    robots: 'index, follow',
  });

  return (
    <main className="min-h-screen bg-[#121212] px-4 py-10 text-[#f8f5f0]">
      <div className="mx-auto max-w-3xl space-y-6 rounded-xl border border-[#2c2c2c] bg-[#1c1c1c] p-6 sm:p-8">
        <div className="flex items-center justify-between border-b border-[#2c2c2c] pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#e52535]" />
            <h1 className="text-xl font-bold">
              {isPrivacy ? 'Política de Privacidade (Modelo)' : 'Termos de Uso (Modelo)'}
            </h1>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs text-[#a3a3a3] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar</span>
          </Link>
        </div>

        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          Aviso importante: este documento é um modelo técnico editável e exige
          revisão jurídica e preenchimento dos dados comerciais (Razão Social,
          CNPJ, DPO/Encarregado e e-mail de contato) antes do lançamento
          comercial.
        </div>

        {isPrivacy ? (
          <div className="space-y-4 text-sm leading-relaxed text-[#d4d4d4]">
            <p>
              <strong>1. Coleta mínima de dados:</strong> Coletamos apenas os
              dados estritamente necessários para processar seu pedido (nome,
              telefone de contato e endereço de entrega quando aplicável).
            </p>
            <p>
              <strong>2. Armazenamento e segurança:</strong> Os dados são
              protegidos por controle de acesso por estabelecimento (RLS),
              criptografia em trânsito (HTTPS) e não armazenamos dados de cartão
              de crédito.
            </p>
            <p>
              <strong>3. Direitos do titular (LGPD):</strong> Você pode
              solicitar acesso, correção ou anonimização/exclusão dos seus dados
              pessoais diretamente junto ao estabelecimento responsável pelo
              pedido.
            </p>
          </div>
        ) : (
          <div className="space-y-4 text-sm leading-relaxed text-[#d4d4d4]">
            <p>
              <strong>1. Objeto:</strong> O DeliveryOS fornece tecnologia de
              cardápio digital e gestão de pedidos para estabelecimentos
              independentes.
            </p>
            <p>
              <strong>2. Responsabilidade comercial:</strong> Preços, preparo,
              prazos de entrega e emissão fiscal são de responsabilidade
              exclusiva do estabelecimento vendedor.
            </p>
            <p>
              <strong>3. Disponibilidade:</strong> Pedidos só podem ser
              concluídos com conexão ativa à internet e durante o horário de
              atendimento configurado pelo estabelecimento.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
