import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

export type OrdersConnectionState =
  | 'connecting'
  | 'realtime'
  | 'polling_fallback'
  | 'offline';

export type SyncReason =
  | 'realtime_event'
  | 'subscribed'
  | 'reconnected'
  | 'online'
  | 'visibility'
  | 'manual';

interface UseOrdersRealtimeOptions {
  supabase: SupabaseClient<Database> | null;
  tenantId: string | undefined;
  onSyncNeeded: (reason: SyncReason) => void;
}

export function useOrdersRealtime({
  supabase,
  tenantId,
  onSyncNeeded,
}: UseOrdersRealtimeOptions) {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [connectionState, setConnectionState] =
    useState<OrdersConnectionState>(() =>
      typeof navigator !== 'undefined' && !navigator.onLine
        ? 'offline'
        : 'connecting',
    );
  const [reconnectNonce, setReconnectNonce] = useState(0);

  const onSyncRef = useRef(onSyncNeeded);
  onSyncRef.current = onSyncNeeded;

  const wasDisconnectedRef = useRef(false);
  const retryAttemptRef = useRef(0);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setConnectionState('connecting');
      setReconnectNonce((n) => n + 1);
      onSyncRef.current('online');
    };

    const handleOffline = () => {
      wasDisconnectedRef.current = true;
      setIsOnline(false);
      setConnectionState('offline');
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        onSyncRef.current('visibility');
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (!supabase || !tenantId || !isOnline) {
      if (!isOnline) {
        setConnectionState('offline');
      }
      return;
    }

    let disposed = false;
    let retryTimer: number | null = null;

    setConnectionState('connecting');

    const channel = supabase
      .channel(`admin-orders-${tenantId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          onSyncRef.current('realtime_event');
        },
      )
      // Eventos só chegam depois desta confirmação do banco, posterior ao SUBSCRIBED.
      .on('system', {}, (payload: { extension?: string; status?: string }) => {
        if (disposed || payload.extension !== 'postgres_changes') return;
        if (payload.status !== 'ok') {
          wasDisconnectedRef.current = true;
          setConnectionState('polling_fallback');
          return;
        }
        setConnectionState('realtime');
        const reason = wasDisconnectedRef.current ? 'reconnected' : 'subscribed';
        wasDisconnectedRef.current = false;
        // Busca o que foi gravado enquanto a inscrição não estava pronta.
        onSyncRef.current(reason);
      })
      .subscribe((status) => {
        if (disposed) return;

        if (status === 'SUBSCRIBED') {
          retryAttemptRef.current = 0;
          return;
        }

        if (
          status === 'TIMED_OUT' ||
          status === 'CHANNEL_ERROR' ||
          status === 'CLOSED'
        ) {
          wasDisconnectedRef.current = true;
          setConnectionState('polling_fallback');

          const delayMs = Math.min(
            30_000,
            3_000 * 2 ** Math.min(retryAttemptRef.current, 3),
          );
          retryAttemptRef.current += 1;
          if (retryTimer === null) {
            retryTimer = window.setTimeout(() => {
              if (!disposed && navigator.onLine) {
                setReconnectNonce((n) => n + 1);
              }
            }, delayMs);
          }
        }
      });

    return () => {
      disposed = true;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      void supabase.removeChannel(channel);
    };
  }, [supabase, tenantId, isOnline, reconnectNonce]);

  const pollingIntervalMs: number | false = !isOnline
    ? false
    : connectionState === 'realtime'
      ? 30_000
      : 5_000;

  return {
    isOnline,
    connectionState,
    pollingIntervalMs,
    isStale: connectionState === 'offline',
  };
}
