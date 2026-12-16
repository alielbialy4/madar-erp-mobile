export type InvalidatedDomain =
  | 'sales'
  | 'vaults'
  | 'expenses'
  | 'purchases'
  | 'customers'
  | 'suppliers'
  | 'shifts'
  | 'inventory'
  | 'products'
  | 'branches'
  | 'dining'
  | 'delivery'
  | 'budgets'
  | 'kitchen'
  | 'employees'
  | 'marketing'
  | 'printers';

type Listener = (domain: InvalidatedDomain) => void;

const listeners = new Set<Listener>();

export function emitDomainInvalidation(...domains: InvalidatedDomain[]): void {
  if (domains.length === 0) return;
  for (const listener of Array.from(listeners)) {
    for (const domain of domains) {
      try {
        listener(domain);
      } catch {
        // Keep invalidation delivery isolated across subscribers.
      }
    }
  }
}

export function subscribeDomainInvalidation(
  domains: InvalidatedDomain[],
  onInvalidate: () => void,
): () => void {
  const watched = new Set(domains);
  const handler: Listener = (domain) => {
    if (watched.has(domain)) {
      onInvalidate();
    }
  };
  listeners.add(handler);
  return () => {
    listeners.delete(handler);
  };
}
