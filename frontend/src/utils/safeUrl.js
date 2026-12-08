/** Allow only explicit http(s) URLs for external links and redirects. */
export function safeExternalUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/** Allow http(s), relative /src/assets/images/, and raster base64 data URLs (never SVG/HTML). */
export function safeImageSrc(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/assets/')) &&
    !trimmed.includes('..')
  ) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return safeExternalUrl(trimmed);
}
