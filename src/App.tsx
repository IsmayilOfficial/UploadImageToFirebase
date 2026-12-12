import { useEffect, useRef, useState } from 'react';

function getExtensionFromMime(mimeType: string, fileName: string): string {
  const mimeMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/bmp': 'bmp',
    'image/svg+xml': 'svg',
  };
  const mapped = mimeMap[mimeType.toLowerCase()];
  if (mapped) return mapped;
  const parts = fileName.split('.');
  return parts.length > 1 ? parts[parts.length - 1] : 'png';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [previewUrl]);

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  const handleChooseClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objectUrl;
    });

    setIsUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const extension = getExtensionFromMime(file.type || 'image/png', file.name);

      const response = await fetch('/api/images/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mimeType: file.type || 'image/png',
          dataBase64,
          extension,
        }),
      });

      if (!response.ok) {
        throw new Error('Upload request failed');
      }

      showToast('Image uploaded successfully');
    } catch {
      showToast('Failed to upload image');
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white select-none">
      {/* Android colorPrimaryDark status bar strip + colorPrimary DarkActionBar */}
      <div className="h-1.5 w-full bg-[#00574B]" />
      <header className="h-14 w-full bg-[#008577] shadow-md flex items-center px-4">
        <h1 className="text-white text-[20px] font-medium tracking-wide">
          Upload image
        </h1>
      </header>

      {/* Main ConstraintLayout mirror: top-left button + 276x238 ImageView at left, ~52.3% vertical bias */}
      <main className="relative flex-1 bg-white">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Choose image to upload"
        />

        <button
          id="button"
          type="button"
          onClick={handleChooseClick}
          disabled={isUploading}
          className="bg-[#D6D7D7] hover:bg-[#CACBCB] active:bg-[#BDBDBD] text-[#212121] text-[14px] font-medium uppercase px-4 py-2.5 rounded-[2px] shadow-[0_2px_2px_rgba(0,0,0,0.2)] cursor-pointer disabled:opacity-70 transition-colors"
        >
          choose  upload
        </button>

        <div
          id="imageView"
          className="w-[276px] h-[238px] absolute left-0 top-[52.3%] -translate-y-1/2 flex items-center justify-center overflow-hidden"
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected upload preview"
              className="w-full h-full object-contain"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-12 h-12 rounded-full bg-[#EEEEEE] flex items-center justify-center text-[#757575]"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-6 h-6"
              >
                <path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z" />
              </svg>
            </div>
          )}
        </div>

        {/* Android Toast.LENGTH_LONG equivalent */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-12 left-1/2 -translate-x-1/2 bg-[#323232]/90 text-white text-[14px] px-5 py-2.5 rounded-full shadow-lg pointer-events-none whitespace-nowrap"
          >
            {toastMessage}
          </div>
        )}
      </main>
    </div>
  );
}
