import React, { useEffect, useId, useState } from 'react';
import { FileText, Image as ImageIcon, UploadCloud, X } from 'lucide-react';
import { formatBytes } from '../utils/format.ts';

interface FileDropzoneProps {
  file: File | null;
  onFileSelect: (file: File | null) => void;
  accept?: string;
  maxBytes?: number;
  label?: string;
  helperText?: string;
  disabled?: boolean;
}

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

export function FileDropzone({
  file,
  onFileSelect,
  accept = 'application/pdf,image/png,image/jpeg',
  maxBytes = DEFAULT_MAX_BYTES,
  label = 'Drop document here or browse',
  helperText = 'PDF, PNG, or JPG up to 5 MB',
  disabled = false,
}: FileDropzoneProps) {
  const inputId = useId();
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (file && file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
    return undefined;
  }, [file]);

  const validateAndPick = (candidate: File | undefined | null) => {
    if (!candidate) return;
    setError(null);
    const allowedTypes = accept.split(',').map((s) => s.trim());
    if (!allowedTypes.includes(candidate.type)) {
      setError('Unsupported file format. Please upload a PDF, PNG, or JPG file.');
      return;
    }
    if (candidate.size > maxBytes) {
      setError(`File exceeds ${formatBytes(maxBytes)} limit.`);
      return;
    }
    onFileSelect(candidate);
  };

  return (
    <div className="space-y-2">
      {!file ? (
        <label
          htmlFor={inputId}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (!disabled) validateAndPick(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center gap-2.5 p-7 border-2 border-dashed rounded transition-colors cursor-pointer text-center ${
            dragActive
              ? 'border-[#7A1F2B] bg-[#7A1F2B]/5 dark:border-[#D4AF63] dark:bg-[#D4AF63]/10'
              : 'border-[#B8913F]/50 bg-[#FBF7EC]/70 dark:bg-[#1E1712]/70 hover:border-[#7A1F2B]/70 dark:hover:border-[#D4AF63]'
          } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
        >
          <UploadCloud className="w-8 h-8 text-[#7A1F2B] dark:text-[#D4AF63]" />
          <div>
            <p className="font-display text-base font-semibold text-[#1B2A41] dark:text-[#F5EFE0]">
              {label}
            </p>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] mt-0.5">{helperText}</p>
          </div>
          <input
            id={inputId}
            type="file"
            accept={accept}
            disabled={disabled}
            onChange={(e) => validateAndPick(e.target.files?.[0])}
            className="sr-only"
          />
        </label>
      ) : (
        <div className="notary-card p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={file.name}
                className="w-12 h-12 rounded object-cover border border-[#B8913F]/40 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded bg-[#7A1F2B]/10 dark:bg-[#A83342]/20 border border-[#B8913F]/35 flex items-center justify-center shrink-0">
                {file.type.includes('pdf') ? (
                  <FileText className="w-6 h-6 text-[#7A1F2B] dark:text-[#E26D7B]" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-[#7A1F2B] dark:text-[#D4AF63]" />
                )}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#1B2A41] dark:text-[#F5EFE0] truncate">
                {file.name}
              </p>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] tabular-nums">
                {formatBytes(file.size)} · {file.type || 'Document'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null);
              onFileSelect(null);
            }}
            disabled={disabled}
            aria-label="Remove selected file"
            className="p-2 rounded border border-[#B8913F]/40 text-[#4B5568] dark:text-[#C7B99E] hover:text-[#7A1F2B] dark:hover:text-[#E26D7B] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-[#7A1F2B] dark:text-[#E26D7B] font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
