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
  | 'printers'
  | 'notifications';

type Subscriber = {
  watched: Set<InvalidatedDomain>;
  onInvalidate: () => void;
};

const listeners = new Set<Subscriber>();

export function emitDomainInvalidation(...domains: InvalidatedDomain[]): void {
  if (domains.length === 0) return;
  for (const subscriber of Array.from(listeners)) {
    if (!domains.some((domain) => subscriber.watched.has(domain))) continue;
    try {
      subscriber.onInvalidate();
    } catch {
      // Keep invalidation delivery isolated across subscribers.
    }
  }
}

export function subscribeDomainInvalidation(
  domains: InvalidatedDomain[],
  onInvalidate: () => void,
): () => void {
  const subscriber: Subscriber = {
    watched: new Set(domains),
    onInvalidate,
  };
  listeners.add(subscriber);
  return () => {
    listeners.delete(subscriber);
  };
}
