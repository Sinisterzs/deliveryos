import { useParams } from 'react-router-dom';
import { PhasePlaceholder } from '@/components/feedback/PhasePlaceholder';

export function AdminDashboardPage() {
  const { slug = 'campos-pizza' } = useParams<{ slug: string }>();

  return (
    <PhasePlaceholder
      title={`Painel Administrativo — ${slug}`}
      description="Gestão em tempo real de pedidos com alerta sonoro, impressão de comanda, histórico, indicadores reais, CRUD de cardápio, tamanhos, sabores, bordas, adicionais, taxas de entrega e identidade visual."
      targetPhase="Fase 5"
      contextLabel={`/admin/${slug}`}
    />
  );
}
