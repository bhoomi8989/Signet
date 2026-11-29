import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !loading && onCancel()}
            className="fixed inset-0 bg-[#15100C]/65 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 notary-card w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded border ${
                    destructive
                      ? 'border-[#7A1F2B]/30 bg-[#7A1F2B]/10 text-[#7A1F2B] dark:text-[#E26D7B]'
                      : 'border-[#B8913F]/40 bg-[#B8913F]/10 text-[#8E6C27] dark:text-[#D4AF63]'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3
                  id="confirm-modal-title"
                  className="font-display text-lg font-bold text-[#1B2A41] dark:text-[#F5EFE0]"
                >
                  {title}
                </h3>
              </div>
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                aria-label="Close modal"
                className="p-1 text-[#4B5568] dark:text-[#C7B99E] hover:text-[#1B2A41] dark:hover:text-[#F5EFE0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-[#4B5568] dark:text-[#C7B99E]">
              {description}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#B8913F]/25">
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium border border-[#B8913F]/45 text-[#1B2A41] dark:text-[#F5EFE0] rounded hover:bg-[#ECE3CE] dark:hover:bg-[#292019] transition-colors cursor-pointer disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={loading}
                className={`px-4 py-2 text-sm font-medium text-[#F5EFE0] rounded transition-colors cursor-pointer disabled:opacity-60 ${
                  destructive
                    ? 'bg-[#7A1F2B] hover:bg-[#621822]'
                    : 'bg-[#1B2A41] hover:bg-[#273B59] dark:bg-[#B8913F] dark:text-[#15100C] dark:hover:bg-[#D4AF63]'
                }`}
              >
                {loading ? 'Processing...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
