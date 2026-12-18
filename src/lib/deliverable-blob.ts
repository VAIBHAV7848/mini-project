export const DELIVERABLE_CHUNK_BYTES = 1_572_864; // 1.5 MiB binary chunk (safe below 4.5 MB Vercel & 5 MB DB limits)
export const MAX_DELIVERABLE_CHUNK_BYTES = 2_500_000;

export function isVercelBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

export function sanitizeDeliverableFileName(rawName: string): string {
  const normalized = rawName.replace(/\\/g, '/');
  const baseName = normalized.slice(normalized.lastIndexOf('/') + 1);
  const cleaned = baseName.replace(/[\r\n"\\/\u0000-\u001f]/g, '_').trim();
  return cleaned || 'deliverable-artifact';
}

export function buildDeliverableBlobPathname(milestoneId: string, fileName: string): string {
  const safeName = sanitizeDeliverableFileName(fileName);
  return `deliverables/${milestoneId}/${safeName}`;
}

export function isTrustedDeliverableBlobUrl(rawUrl: string, milestoneId: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const isVercelBlobHost =
      host === 'blob.vercel-storage.com' || host.endsWith('.blob.vercel-storage.com');
    if (!isVercelBlobHost) return false;
    const expectedPrefix = `/deliverables/${milestoneId}/`;
    return parsed.pathname.startsWith(expectedPrefix);
  } catch {
    return false;
  }
}
