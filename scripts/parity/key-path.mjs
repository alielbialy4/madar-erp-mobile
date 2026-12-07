/** Normalize indexed FormData keys to a canonical nested property path. */
export function normalizeFormKey(key) {
  return key
    .replace(/\[\]/g, '.*')
    .replace(/\[\$\{[^}]+\}\]/g, '.*')
    .replace(/\[\d+\]/g, '.*')
    .replace(/\[([A-Za-z_$][\w$]*)\]/g, '.$1')
    .replace(/\[(\*)\]/g, '.*');
}
