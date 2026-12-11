import type { PosCatalog, SalesChannelPricingContract } from '@/types/api';

/**
 * Contract negotiation defaults to `sales_channel_price_v1`.
 * V2 and V3 remain dormant unless explicitly configured; unsupported contracts fail closed.
 */
export function requestedSalesChannelPricingContract(
  configured = process.env.EXPO_PUBLIC_SALES_CHANNEL_PRICING_CONTRACT,
): SalesChannelPricingContract | null {
  if (configured == null || configured.trim() === '' || configured === 'sales_channel_price_v1') {
    return 'sales_channel_price_v1';
  }
  if (configured === 'sales_channel_price_v2') return 'sales_channel_price_v2';
  if (configured === 'sales_channel_price_v3') return 'sales_channel_price_v3';
  return null;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';

function pureAtob(input: string): string {
  const str = input.replace(/=+$/, '');
  let output = '';
  for (let bc = 0, bs = 0, buffer: number, idx = 0; (buffer = str.charCodeAt(idx++)); ) {
    const charIndex = BASE64_CHARS.indexOf(String.fromCharCode(buffer));
    if (charIndex === -1) continue;
    bs = bc % 4 ? bs * 64 + charIndex : charIndex;
    if (bc++ % 4) {
      output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6)));
    }
  }
  return output;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
    const decode =
      typeof globalThis.atob === 'function' ? globalThis.atob(padded) : pureAtob(padded);
    const parsed = JSON.parse(decode);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function channelTokenClaims(token?: string | null): {
  contract?: string | null;
  expires_at?: string | number | null;
  exp?: number | null;
} | null {
  if (!token) return null;
  const payload = decodeBase64UrlJson(token.split('.', 1)[0] ?? '');
  if (!payload) return null;
  return {
    contract: payload.contract != null ? String(payload.contract) : null,
    expires_at:
      typeof payload.expires_at === 'string' || typeof payload.expires_at === 'number'
        ? payload.expires_at
        : null,
    exp: typeof payload.exp === 'number' ? payload.exp : null,
  };
}

export function isSignedChannelTokenExpired(token?: string | null, nowMs = Date.now()): boolean {
  const claims = channelTokenClaims(token);
  if (!claims) return true;
  if (typeof claims.exp === 'number' && Number.isFinite(claims.exp)) {
    return claims.exp * 1000 <= nowMs;
  }
  if (claims.expires_at != null) {
    const raw = claims.expires_at;
    const ms = typeof raw === 'number' ? (raw > 1e12 ? raw : raw * 1000) : Date.parse(String(raw));
    if (Number.isFinite(ms)) return ms <= nowMs;
  }
  return false;
}

export function catalogSupportsPricingContract(
  catalog: PosCatalog | null | undefined,
  contract: SalesChannelPricingContract | null | undefined,
): boolean {
  if (!catalog || !contract) return false;
  if (contract === 'sales_channel_price_v1') return true;
  const channels = catalog.sales_channels?.enabled ? catalog.sales_channels.channels ?? [] : [];
  if (channels.some((channel) => channel.pricing_contract !== contract)) return false;
  for (const product of catalog.products ?? []) {
    for (const [channelId, price] of Object.entries(product.sales_channel_pricing ?? {})) {
      if (channels.length > 0 && !channels.some((ch) => ch.id === channelId)) return false;
      if (price.contract !== contract || channelTokenClaims(price.token)?.contract !== contract) return false;
    }
  }
  return true;
}

export function catalogForPricingContract(
  catalog: PosCatalog | null,
  contract: SalesChannelPricingContract | null | undefined,
): PosCatalog | null {
  if (!catalog) return null;
  if (contract === 'sales_channel_price_v1') {
    const channels = catalog.sales_channels?.channels ?? [];
    const hasUnsupportedRequired = channels.some(
      (ch) => ch.pricing_contract && ch.pricing_contract !== 'sales_channel_price_v1',
    );
    if (!hasUnsupportedRequired) return catalog;
  } else if (catalogSupportsPricingContract(catalog, contract)) {
    return catalog;
  }
  return {
    ...catalog,
    products: (catalog.products ?? []).map((product) => ({
      ...product,
      sales_channel_pricing: undefined,
    })),
    sales_channels: catalog.sales_channels
      ? { ...catalog.sales_channels, enabled: false, channels: [] }
      : catalog.sales_channels,
  };
}
