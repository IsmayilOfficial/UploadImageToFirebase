import type { UploadOptimizationOptions } from '../types/image';

export interface PreparedImageFile {
  file: File;
  width: number;
  height: number;
  originalSizeBytes: number;
  optimizedToWebP: boolean;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image dimensions'));
    };
    img.src = url;
  });
}

function replaceExtensionWithWebp(filename: string): string {
  const idx = filename.lastIndexOf('.');
  if (idx <= 0) return `${filename}.webp`;
  return `${filename.slice(0, idx)}.webp`;
}

export async function prepareImageForUpload(
  file: File,
  options: UploadOptimizationOptions
): Promise<PreparedImageFile> {
  const originalSizeBytes = file.size;

  let naturalWidth = 0;
  let naturalHeight = 0;
  let imgEl: HTMLImageElement | null = null;

  try {
    imgEl = await loadImageElement(file);
    naturalWidth = imgEl.naturalWidth || 0;
    naturalHeight = imgEl.naturalHeight || 0;
  } catch {
    return {
      file,
      width: 0,
      height: 0,
      originalSizeBytes,
      optimizedToWebP: false,
    };
  }

  const isGif = file.type === 'image/gif';
  if (!options.enabled || isGif || !imgEl || naturalWidth === 0 || naturalHeight === 0) {
    return {
      file,
      width: naturalWidth,
      height: naturalHeight,
      originalSizeBytes,
      optimizedToWebP: false,
    };
  }

  let targetWidth = naturalWidth;
  let targetHeight = naturalHeight;
  const maxDim = options.maxDimension;

  if (maxDim > 0 && (naturalWidth > maxDim || naturalHeight > maxDim)) {
    const scale = maxDim / Math.max(naturalWidth, naturalHeight);
    targetWidth = Math.max(1, Math.round(naturalWidth * scale));
    targetHeight = Math.max(1, Math.round(naturalHeight * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      file,
      width: naturalWidth,
      height: naturalHeight,
      originalSizeBytes,
      optimizedToWebP: false,
    };
  }

  ctx.drawImage(imgEl, 0, 0, targetWidth, targetHeight);

  const webpBlob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/webp', options.quality);
  });

  if (!webpBlob) {
    return {
      file,
      width: naturalWidth,
      height: naturalHeight,
      originalSizeBytes,
      optimizedToWebP: false,
    };
  }

  const resized = targetWidth !== naturalWidth || targetHeight !== naturalHeight;
  // Keep WebP if resized or strictly smaller than original
  if (resized || webpBlob.size < file.size) {
    const optimizedFile = new File([webpBlob], replaceExtensionWithWebp(file.name), {
      type: 'image/webp',
      lastModified: Date.now(),
    });
    return {
      file: optimizedFile,
      width: targetWidth,
      height: targetHeight,
      originalSizeBytes,
      optimizedToWebP: true,
    };
  }

  return {
    file,
    width: naturalWidth,
    height: naturalHeight,
    originalSizeBytes,
    optimizedToWebP: false,
  };
}
