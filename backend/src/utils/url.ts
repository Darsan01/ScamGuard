export function parseHttpUrl(value: string): URL | null {
  try {
    const candidate = value.startsWith('www.') ? `https://${value}` : value;
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}
