import type { AdminOrderRow } from '@/features/admin/lib/analytics';

const ALERTED_STORAGE_KEY = 'deliveryos-alerted-orders';
const SOUND_PREF_PREFIX = 'deliveryos-sound-enabled';
const CHANNEL_NAME = 'deliveryos-order-alerts';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  return audioCtx;
}

export function getSoundPreference(scopeKey = 'default'): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(`${SOUND_PREF_PREFIX}:${scopeKey}`) === 'true';
  } catch {
    return false;
  }
}

export function setSoundPreference(enabled: boolean, scopeKey = 'default'): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      `${SOUND_PREF_PREFIX}:${scopeKey}`,
      enabled ? 'true' : 'false',
    );
  } catch {
    // ignore storage errors
  }
}

export async function unlockAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }
  return ctx.state === 'running';
}

export async function playNewOrderChime(): Promise<{
  played: boolean;
  blocked: boolean;
}> {
  const ctx = getAudioContext();
  if (!ctx) return { played: false, blocked: true };

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return { played: false, blocked: true };
    }
  }

  if (ctx.state !== 'running') {
    return { played: false, blocked: true };
  }

  const now = ctx.currentTime;
  const notes = [880, 1174.66]; // A5 -> D6

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.14);

    gain.gain.setValueAtTime(0.001, now + idx * 0.14);
    gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.14);
    osc.stop(now + idx * 0.14 + 0.3);
  });

  return { played: true, blocked: false };
}

export function hasAlertedOrder(orderId: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = window.localStorage.getItem(ALERTED_STORAGE_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as string[];
    return list.includes(orderId);
  } catch {
    return false;
  }
}

export function markOrderAlerted(orderId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(ALERTED_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(orderId)) {
      const trimmed = [...list.slice(-150), orderId];
      window.localStorage.setItem(ALERTED_STORAGE_KEY, JSON.stringify(trimmed));
    }
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ type: 'ORDER_ALERTED', orderId });
      ch.close();
    }
  } catch {
    // ignore storage errors
  }
}

export function subscribeAlertChannel(
  onOrderAlerted: (orderId: string) => void,
): () => void {
  if (typeof BroadcastChannel === 'undefined') {
    return () => {};
  }
  const ch = new BroadcastChannel(CHANNEL_NAME);
  ch.onmessage = (event: MessageEvent<{ type?: string; orderId?: string }>) => {
    if (event.data?.type === 'ORDER_ALERTED' && event.data.orderId) {
      onOrderAlerted(event.data.orderId);
    }
  };
  return () => {
    ch.close();
  };
}

export function detectNewUnalertedOrders(
  orders: AdminOrderRow[],
  baselineSeenIds: Set<string>,
  isReconnect: boolean,
): {
  newOrders: AdminOrderRow[];
  coalescedCount: number;
} {
  const newOrders = orders.filter(
    (o) =>
      o.status === 'pending_confirmation' &&
      !baselineSeenIds.has(o.id) &&
      !hasAlertedOrder(o.id),
  );

  return {
    newOrders,
    coalescedCount: isReconnect && newOrders.length > 1 ? newOrders.length : 0,
  };
}
