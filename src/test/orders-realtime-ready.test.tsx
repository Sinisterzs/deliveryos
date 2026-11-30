import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useOrdersRealtime } from '@/features/admin/hooks/useOrdersRealtime';

type SystemPayload = { extension: string; status: string };

function fakeRealtime() {
  const handlers: {
    system?: (payload: SystemPayload) => void;
    status?: (status: string) => void;
  } = {};
  const channel = {
    on(type: string, _filter: unknown, handler: (payload: SystemPayload) => void) {
      if (type === 'system') handlers.system = handler;
      return channel;
    },
    subscribe(callback: (status: string) => void) {
      handlers.status = callback;
      return channel;
    },
  };
  const supabase = { channel: () => channel, removeChannel: () => Promise.resolve('ok') };
  return {
    supabase: supabase as never,
    join: () => act(() => handlers.status?.('SUBSCRIBED')),
    fail: () => act(() => handlers.status?.('CHANNEL_ERROR')),
    system: (status: string, extension = 'postgres_changes') =>
      act(() => handlers.system?.({ extension, status })),
  };
}

function open() {
  const realtime = fakeRealtime();
  const onSyncNeeded = vi.fn();
  const { result } = renderHook(() =>
    useOrdersRealtime({ supabase: realtime.supabase, tenantId: 't-1', onSyncNeeded }),
  );
  return { realtime, onSyncNeeded, result };
}

describe('inscrição em tempo real dos pedidos', () => {
  it('entrar no canal ainda não garante eventos: mantém a consulta rápida', () => {
    const { realtime, onSyncNeeded, result } = open();
    realtime.join();
    realtime.system('ok', 'broadcast');
    expect(result.current.connectionState).toBe('connecting');
    expect(result.current.pollingIntervalMs).toBe(5_000);
    expect(onSyncNeeded).not.toHaveBeenCalled();
  });

  it('com o banco inscrito, busca o que entrou antes e ativa o tempo real', () => {
    const { realtime, onSyncNeeded, result } = open();
    realtime.join();
    realtime.system('ok');
    expect(onSyncNeeded).toHaveBeenCalledWith('subscribed');
    expect(result.current.connectionState).toBe('realtime');
    expect(result.current.pollingIntervalMs).toBe(30_000);
  });

  it('falha na inscrição do banco não mostra tempo real; ao voltar, ressincroniza', () => {
    const { realtime, onSyncNeeded, result } = open();
    realtime.join();
    realtime.system('error');
    expect(result.current.connectionState).toBe('polling_fallback');
    realtime.system('ok');
    expect(onSyncNeeded).toHaveBeenLastCalledWith('reconnected');
    expect(result.current.connectionState).toBe('realtime');
  });

  it('erro do canal continua indo para a consulta de reserva', () => {
    const { realtime, result } = open();
    realtime.fail();
    expect(result.current.connectionState).toBe('polling_fallback');
  });
});
