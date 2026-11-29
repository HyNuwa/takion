/**
 * Canonical JSON used as AES-GCM additional data: object keys sorted by UTF-16 code unit
 * order (Array.prototype.sort default), no whitespace, primitives via JSON.stringify.
 * Only strings, safe integers, booleans and nested plain objects are allowed.
 */
export function canonicalJson(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new Error('canonicalJson: only safe integers are allowed');
    return JSON.stringify(value);
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    return (
      '{' +
      Object.keys(obj)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k]))
        .join(',') +
      '}'
    );
  }
  throw new Error(`canonicalJson: unsupported value type ${value === null ? 'null' : typeof value}`);
}
