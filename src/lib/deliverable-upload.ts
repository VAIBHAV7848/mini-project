import { upload } from '@vercel/blob/client';
import {
  DELIVERABLE_CHUNK_BYTES,
  buildDeliverableBlobPathname,
} from '@/lib/deliverable-blob';

export interface DeliverableUploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface UploadedDeliverableArtifact {
  fileName: string;
  fileUrl: string;
  contentType: string;
  fileSize: number;
  blobUrl?: string;
  uploadId?: string;
}

function createUploadId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

async function fetchUploadCapabilities(actorId?: string): Promise<{
  blobEnabled: boolean;
  chunkSizeBytes: number;
}> {
  try {
    const res = await fetch('/api/deliverables/blob', {
      method: 'GET',
      headers: actorId ? { 'x-user-id': actorId } : undefined,
    });
    if (!res.ok) {
      return { blobEnabled: false, chunkSizeBytes: DELIVERABLE_CHUNK_BYTES };
    }
    const json = await res.json();
    return {
      blobEnabled: Boolean(json?.data?.blobEnabled),
      chunkSizeBytes: Number(json?.data?.chunkSizeBytes) || DELIVERABLE_CHUNK_BYTES,
    };
  } catch {
    return { blobEnabled: false, chunkSizeBytes: DELIVERABLE_CHUNK_BYTES };
  }
}

export async function uploadDeliverableArtifact({
  file,
  milestoneId,
  actorId,
  origin,
  onProgress,
}: {
  file: File;
  milestoneId: string;
  actorId?: string;
  origin: string;
  onProgress?: (progress: DeliverableUploadProgress) => void;
}): Promise<UploadedDeliverableArtifact> {
  const contentType = file.type || 'application/octet-stream';
  const fileUrl = `${origin}/api/deliverables/${milestoneId}`;
  const { blobEnabled, chunkSizeBytes } = await fetchUploadCapabilities(actorId);

  if (blobEnabled) {
    const pathname = buildDeliverableBlobPathname(milestoneId, file.name);
    const blobResult = await upload(pathname, file, {
      access: 'private',
      handleUploadUrl: '/api/deliverables/blob',
      contentType,
      multipart: file.size > 4 * 1024 * 1024,
      clientPayload: JSON.stringify({ milestoneId }),
      headers: actorId ? { 'x-user-id': actorId } : undefined,
      onUploadProgress: (evt) => {
        onProgress?.({
          loaded: evt.loaded,
          total: evt.total || file.size,
          percentage: Math.min(100, Math.max(0, Math.round(evt.percentage))),
        });
      },
    });

    return {
      fileName: file.name,
      fileUrl,
      contentType: blobResult.contentType || contentType,
      fileSize: file.size,
      blobUrl: blobResult.url,
    };
  }

  const chunkSize = chunkSizeBytes > 0 ? chunkSizeBytes : DELIVERABLE_CHUNK_BYTES;
  const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
  const uploadId = createUploadId();

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
    const start = chunkIndex * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    const slice = file.slice(start, end);

    const chunkHeaders: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'x-upload-id': uploadId,
      'x-milestone-id': milestoneId,
      'x-chunk-index': String(chunkIndex),
      'x-total-chunks': String(totalChunks),
    };
    if (actorId) {
      chunkHeaders['x-user-id'] = actorId;
    }

    const res = await fetch('/api/deliverables/chunks', {
      method: 'POST',
      headers: chunkHeaders,
      body: slice,
    });
    const chunkJson = await res.json().catch(() => null);
    if (!res.ok || !chunkJson?.success) {
      throw new Error(
        chunkJson?.error?.message || `Failed to upload chunk ${chunkIndex + 1} of ${totalChunks}.`
      );
    }

    onProgress?.({
      loaded: end,
      total: file.size,
      percentage: file.size === 0 ? 100 : Math.min(100, Math.round((end / file.size) * 100)),
    });
  }

  return {
    fileName: file.name,
    fileUrl,
    contentType,
    fileSize: file.size,
    uploadId,
  };
}
