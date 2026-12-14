import type { EmbedInboundMessage, EmbedOutboundMessage } from '../types/embed';

export function isEmbeddedMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('embed') === '1' || params.get('embed') === 'true' || window.self !== window.top;
}

export function getEmbedParentOrigin(): string {
  if (typeof window === 'undefined') return '*';
  const params = new URLSearchParams(window.location.search);
  const origin = params.get('parent_origin');
  return origin && origin.startsWith('http') ? origin : '*';
}

export function postToParent(message: EmbedOutboundMessage, targetOrigin = '*'): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  try {
    window.parent.postMessage(
      {
        source: 'mvp-product-configurator',
        ...message,
      },
      targetOrigin || '*',
    );
  } catch {
    // Fallback for opaque sandboxed origins
    window.parent.postMessage(
      {
        source: 'mvp-product-configurator',
        ...message,
      },
      '*',
    );
  }
}

export function subscribeParentMessages(
  onMessage: (message: EmbedInboundMessage) => void,
): () => void {
  const listener = (event: MessageEvent) => {
    const data = event.data as Record<string, unknown> | null;
    if (!data || typeof data !== 'object') return;
    if (data.target !== 'mvp-product-configurator') return;
    onMessage(data as unknown as EmbedInboundMessage);
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}
