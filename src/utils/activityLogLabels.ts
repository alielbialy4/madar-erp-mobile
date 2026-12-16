import { i18n } from '@/i18n';

export type ActivityLogLike = {
  action?: unknown;
  description?: unknown;
  model_type?: unknown;
  user?: { name?: unknown } | null;
  user_name?: unknown;
  new_values?: Record<string, unknown> | null;
  properties?: Record<string, unknown> | null;
};

const CRUD_EVENTS = new Set(['create', 'update', 'delete', 'login', 'logout']);

/** Normalizes PHP class names such as `App\Models\PayrollRun` to `PayrollRun`. */
export function normalizeActivityModelType(modelType: unknown): string {
  const raw = String(modelType ?? '').trim();
  if (!raw) return '';
  if (!raw.includes('\\')) return raw;
  return raw.split('\\').pop() || raw;
}

function humanizeCode(value: string): string {
  const spaced = value
    .replace(/[\\/]+/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  if (!spaced) return value;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function translateIfExists(key: string, options?: Record<string, unknown>): string | null {
  if (!key || !i18n.exists(key)) return null;
  const translated = String(i18n.t(key, options as never) ?? '');
  if (!translated || translated === key) return null;
  return translated;
}

/** Resolves a localized label for an activity log action or event code. */
export function getActivityActionLabel(action: unknown): string {
  const raw = String(action ?? '').trim();
  if (!raw) return '—';
  return (
    translateIfExists(`activityLog.action.${raw}`) ||
    translateIfExists(`activityLog.event.${raw}`) ||
    humanizeCode(raw)
  );
}

/** Resolves a localized label for an activity log model type or class path. */
export function getActivityModelLabel(modelType: unknown): string {
  const normalized = normalizeActivityModelType(modelType);
  if (!normalized) return '—';
  return (
    translateIfExists(`activityLog.model.${normalized}`) ||
    translateIfExists(`activityLog.filter.model.${normalized}`) ||
    humanizeCode(normalized)
  );
}

/** Resolves a localized description for stored keys, event slugs, and plain audit text. */
export function getActivityLogDescription(log: ActivityLogLike): string {
  const values =
    log.new_values && typeof log.new_values === 'object'
      ? log.new_values
      : log.properties && typeof log.properties === 'object'
        ? log.properties
        : {};
  const event = typeof values.event === 'string' ? values.event.trim() : '';
  const stored = String(log.description ?? '').trim();
  const action = String(log.action ?? '').trim();
  const userName =
    (typeof values.user === 'string' && values.user.trim()) ||
    (typeof log.user?.name === 'string' && log.user.name.trim()) ||
    (typeof log.user_name === 'string' && log.user_name.trim()) ||
    '';

  if (event && !CRUD_EVENTS.has(event)) {
    const fromEvent = translateIfExists(`activityLog.event.${event}`);
    if (fromEvent) return fromEvent;
  }

  if (stored) {
    const interpolation = {
      user: userName || i18n.t('ui.system', { defaultValue: 'النظام' }),
      action: getActivityActionLabel(event || action),
      model: getActivityModelLabel(
        typeof values.model === 'string' && values.model.trim() ? values.model : log.model_type,
      ),
    };

    const fromStoredKey = translateIfExists(stored, interpolation);
    if (fromStoredKey) return fromStoredKey;

    const fromStoredEvent = translateIfExists(`activityLog.event.${stored}`);
    if (fromStoredEvent) return fromStoredEvent;

    if (stored === 'activityLog.desc.user_action') {
      return `${interpolation.user} · ${interpolation.action} · ${interpolation.model}`;
    }

    return stored;
  }

  if (action) {
    const fromAction = translateIfExists(`activityLog.event.${action}`);
    if (fromAction) return fromAction;
    return getActivityActionLabel(action);
  }

  return '—';
}
