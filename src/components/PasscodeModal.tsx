import React, { useEffect, useRef, useState } from 'react';
import { Lock, Eye, EyeOff, AlertCircle, ShieldCheck, X, Loader2 } from 'lucide-react';

interface PasscodeModalProps {
  open: boolean;
  onClose: () => void;
  onVerified: (token: string) => void;
}

export const PasscodeModal: React.FC<PasscodeModalProps> = ({
  open,
  onClose,
  onVerified,
}) => {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setPasscode('');
      setShowPasscode(false);
      setErrorMsg(null);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) {
      setErrorMsg('يرجى إدخال كلمة السر.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/action-auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.token) {
        setErrorMsg(
          typeof data?.error === 'string' ? data.error : 'كلمة السر غير صحيحة.'
        );
        return;
      }

      setPasscode('');
      onVerified(String(data.token));
    } catch {
      setErrorMsg('تعذر التحقق من كلمة السر. يرجى المحاولة مرة أخرى.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] shadow-2xl p-5 sm:p-6 text-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#e5e1d8] dark:border-[#333a42]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#1f2a37] dark:text-[#eceff3]">
                تأكيد كلمة سر التعديل
              </h3>
              <p className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">
                أدخل كلمة السر للمتابعة (إضافة / تعديل / حذف)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-lg text-[#6b7280] hover:bg-[#f6f4ef] dark:hover:bg-[#16191d] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#fef2f2] dark:bg-red-950/40 border border-[#fecaca] dark:border-red-800/50 text-xs sm:text-sm text-[#b91c1c] dark:text-red-300 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs sm:text-sm font-bold mb-1.5 text-[#1f2a37] dark:text-[#eceff3]">
              كلمة السر *
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                type={showPasscode ? 'text' : 'password'}
                required
                autoComplete="off"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="أدخل كلمة السر..."
                className="w-full pr-3.5 pl-11 py-2.5 min-h-[46px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((prev) => !prev)}
                aria-label={showPasscode ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6b7280] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[42px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] text-xs sm:text-sm font-bold text-[#6b7280] dark:text-[#9aa3ad] hover:bg-[#f6f4ef] dark:hover:bg-[#16191d] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#8a5a2b] hover:bg-[#734a22] disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>{loading ? 'جاري التحقق...' : 'تحقق ومتابعة'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
