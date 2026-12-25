import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';

interface Props {
  category: 'Players' | 'Stadiums' | 'Animations';
  slotId: string;
  label: string;
  accept?: string;
  onUploaded: (url: string) => void;
}

export function AssetUploader({
  category,
  slotId,
  label,
  accept = 'image/png,image/jpeg,image/webp',
  onUploaded,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 3 * 1024 * 1024) {
      setError('Max 3 MB');
      return;
    }
    setBusy(true);
    try {
      const reader = new FileReader();
      const base64Data: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });
      const mimeType =
        file.type === 'image/png' ||
        file.type === 'image/jpeg' ||
        file.type === 'image/webp' ||
        file.type === 'application/json'
          ? file.type
          : category === 'Animations'
            ? 'application/json'
            : 'image/png';

      const resp = await fetch('/api/assets/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          slotId,
          mimeType,
          base64Data,
        }),
      });
      const json = (await resp.json()) as { ok?: boolean; url?: string; error?: string };
      if (!resp.ok || !json.ok || !json.url) {
        setError(json.error || 'Upload failed');
      } else {
        onUploaded(json.url);
      }
    } catch {
      setError('Upload failed');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <input ref={inputRef} type="file" accept={accept} className="hidden" onChange={handleFile} />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className="flex h-9 items-center gap-1.5 border border-white/20 bg-slate-800 px-3 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
      >
        <Upload className="h-3.5 w-3.5 text-amber-400" />
        <span>{busy ? '...' : label}</span>
      </button>
      {error && <span className="text-[11px] text-red-400">{error}</span>}
    </div>
  );
}
