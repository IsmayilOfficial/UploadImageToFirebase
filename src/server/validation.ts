import type { AllowedMimeType } from '../types/image';

export const ALLOWED_MIME_TYPES: readonly AllowedMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXT: Record<AllowedMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

export interface DetectedImageSignature {
  mimeType: AllowedMimeType;
  extension: string;
}

export function normalizeDeclaredMime(mimeType: string): AllowedMimeType | null {
  const lowered = mimeType.trim().toLowerCase();
  if (lowered === 'image/jpg') return 'image/jpeg';
  if ((ALLOWED_MIME_TYPES as readonly string[]).includes(lowered)) {
    return lowered as AllowedMimeType;
  }
  return null;
}

export function detectImageFormatFromBuffer(buffer: Buffer): DetectedImageSignature | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // GIF: GIF87a or GIF89a
  const gifHeader = buffer.subarray(0, 6).toString('ascii');
  if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
    return { mimeType: 'image/gif', extension: 'gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  // AVIF: ISO BMFF 'ftyp' at offset 4 with brand 'avif' or 'avis' (or 'mif1' with avif)
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brandWindow = buffer.subarray(8, Math.min(buffer.length, 32)).toString('ascii');
    if (brandWindow.includes('avif') || brandWindow.includes('avis')) {
      return { mimeType: 'image/avif', extension: 'avif' };
    }
  }

  return null;
}

export function sanitizeFilename(rawFilename: string, fallbackExt = 'png'): string {
  const base = rawFilename.split(/[/\\]/).pop() ?? '';
  const cleaned = base
    .replace(/[\x00-\x1f\x7f<>:"|?*]/g, '')
    .replace(/\s+/g, '-')
    .trim();

  if (!cleaned) {
    return `image-${Date.now()}.${fallbackExt}`;
  }
  return cleaned.slice(0, 255);
}

export function isValidResourceId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function sanitizeAlbumName(rawAlbum: unknown): string {
  if (typeof rawAlbum !== 'string') return 'Unsorted';
  const cleaned = rawAlbum
    .replace(/[\x00-\x1f\x7f<>:"|?*\\/]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Unsorted';
  return cleaned.slice(0, 60);
}

export function sanitizeTags(rawTags: unknown): string[] {
  let candidates: string[] = [];
  if (Array.isArray(rawTags)) {
    candidates = rawTags.filter((item): item is string => typeof item === 'string');
  } else if (typeof rawTags === 'string') {
    candidates = rawTags.split(',');
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of candidates) {
    const cleaned = item
      .replace(/[\x00-\x1f\x7f<>:"|?*\\/]/g, '')
      .trim()
      .replace(/^#+/, '')
      .trim()
      .replace(/\s+/g, '-')
      .toLowerCase()
      .slice(0, 32);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
      if (result.length >= 10) break;
    }
  }
  return result;
}

export function renameTagInList(
  tags: readonly string[],
  rawSourceTag: string,
  rawTargetTag: string
): { nextTags: string[]; changed: boolean; sourceTag: string; targetTag: string } {
  const [sourceTag] = sanitizeTags([rawSourceTag]);
  const [targetTag] = sanitizeTags([rawTargetTag]);
  if (!sourceTag || !targetTag || sourceTag === targetTag) {
    return {
      nextTags: sanitizeTags([...tags]),
      changed: false,
      sourceTag: sourceTag ?? '',
      targetTag: targetTag ?? '',
    };
  }

  if (!tags.includes(sourceTag)) {
    return { nextTags: sanitizeTags([...tags]), changed: false, sourceTag, targetTag };
  }

  const nextTags = sanitizeTags(tags.map((t) => (t === sourceTag ? targetTag : t)));
  return { nextTags, changed: true, sourceTag, targetTag };
}

export function removeTagFromList(
  tags: readonly string[],
  rawSourceTag: string
): { nextTags: string[]; changed: boolean; sourceTag: string } {
  const [sourceTag] = sanitizeTags([rawSourceTag]);
  if (!sourceTag || !tags.includes(sourceTag)) {
    return { nextTags: sanitizeTags([...tags]), changed: false, sourceTag: sourceTag ?? '' };
  }
  const nextTags = sanitizeTags(tags.filter((t) => t !== sourceTag));
  return { nextTags, changed: true, sourceTag };
}

export interface ValidationInput {
  buffer: Buffer;
  declaredMimeType: string;
  filename: string;
  width?: number;
  height?: number;
  totalSizeBytes?: number;
}

export type ValidationResult =
  | {
      valid: true;
      mimeType: AllowedMimeType;
      extension: string;
      filename: string;
      sizeBytes: number;
      width: number;
      height: number;
    }
  | {
      valid: false;
      error: string;
      status: number;
    };

export function validateImageUpload(input: ValidationInput): ValidationResult {
  const sizeBytes = input.totalSizeBytes ?? input.buffer.length;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: 'Image file is empty.', status: 400 };
  }
  if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File exceeds the 10 MB limit (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB provided).`,
      status: 413,
    };
  }

  const normalizedDeclared = normalizeDeclaredMime(input.declaredMimeType);
  if (!normalizedDeclared) {
    return {
      valid: false,
      error: `Unsupported format "${input.declaredMimeType || 'unknown'}". Allowed formats: JPEG, PNG, WebP, GIF, AVIF.`,
      status: 415,
    };
  }

  const signature = detectImageFormatFromBuffer(input.buffer);
  if (!signature) {
    return {
      valid: false,
      error: 'File content failed server image signature verification. Ensure the file is a valid JPEG, PNG, WebP, GIF, or AVIF image.',
      status: 415,
    };
  }

  if (signature.mimeType !== normalizedDeclared) {
    return {
      valid: false,
      error: `Declared MIME type (${normalizedDeclared}) does not match file binary signature (${signature.mimeType}).`,
      status: 415,
    };
  }

  const safeWidth =
    typeof input.width === 'number' && Number.isFinite(input.width) && input.width >= 0 && input.width <= 20000
      ? Math.round(input.width)
      : 0;
  const safeHeight =
    typeof input.height === 'number' && Number.isFinite(input.height) && input.height >= 0 && input.height <= 20000
      ? Math.round(input.height)
      : 0;

  const extension = MIME_TO_EXT[signature.mimeType];
  const filename = sanitizeFilename(input.filename, extension);

  return {
    valid: true,
    mimeType: signature.mimeType,
    extension,
    filename,
    sizeBytes,
    width: safeWidth,
    height: safeHeight,
  };
}
