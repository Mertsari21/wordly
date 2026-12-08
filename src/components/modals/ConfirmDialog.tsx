import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Onayla',
  cancelLabel = 'Vazgeç',
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!open) {
      setIsConfirming(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isConfirming) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isConfirming, onCancel]);

  if (!open) return null;

  const handleConfirmClick = async () => {
    if (isConfirming) return;
    setIsConfirming(true);
    try {
      await onConfirm();
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0F172A]/40 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isConfirming) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white border border-[#E3ECF8] p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                tone === 'danger'
                  ? 'bg-[#FFF1F2] text-[#E11D48]'
                  : 'bg-[#EAF1FF] text-[#1D5CE5]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-[#0F172A] break-words min-w-0">{title}</h3>
          </div>
          <button
            type="button"
            disabled={isConfirming}
            onClick={onCancel}
            aria-label="Kapat"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FB] disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-[#475569] leading-relaxed break-words [overflow-wrap:anywhere]">
          {description}
        </p>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            disabled={isConfirming}
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl border border-[#E3ECF8] bg-white text-sm font-medium text-[#0F172A] hover:bg-[#EEF3FB] transition-colors min-h-[44px] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isConfirming}
            onClick={() => void handleConfirmClick()}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-colors min-h-[44px] disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-[#E11D48] hover:bg-[#BE123C]'
                : 'bg-[#1D5CE5] hover:bg-[#1446B8]'
            }`}
          >
            {isConfirming ? 'İşleniyor...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
