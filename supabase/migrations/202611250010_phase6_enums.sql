-- DeliveryOS — Fase 6 (Parte 1): Extensão do enum subscription_status
-- Separado em migration própria para evitar uso do novo valor na mesma transação.

ALTER TYPE public.subscription_status ADD VALUE IF NOT EXISTS 'pending';
