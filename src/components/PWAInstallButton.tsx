import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, Share2, PlusSquare, X } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // If already running as an installed PWA, hide button
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-2 rounded-xl bg-[#2f6f62] hover:bg-[#25584e] active:scale-95 text-white text-xs sm:text-sm font-semibold px-3 py-2 shadow-sm transition-all duration-150 cursor-pointer"
        title="تثبيت التطبيق على جهازك"
      >
        <Download className="w-4 h-4" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  // iOS Safari flow
  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 rounded-xl border border-[#8a5a2b]/30 bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/20 active:scale-95 text-xs font-semibold px-2.5 py-1.5 transition-all duration-150 cursor-pointer"
          title="تثبيت على الشاشة الرئيسية (iOS)"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>إضافة للشاشة الرئيسية</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#20252b] p-6 shadow-2xl border border-[#e5e1d8] dark:border-[#333a42] text-right">
              <div className="flex items-center justify-between pb-3 border-b border-[#e5e1d8] dark:border-[#333a42] mb-4">
                <h3 className="text-base font-bold text-[#8a5a2b] dark:text-[#d9a066] flex items-center gap-2">
                  <Download className="w-5 h-5 text-[#2f6f62]" />
                  <span>تثبيت التطبيق على آيفون / آيباد</span>
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-[#16191d]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3.5 text-sm text-gray-700 dark:text-gray-300">
                <div className="flex items-start gap-3 p-2.5 rounded-xl bg-gray-50 dark:bg-[#16191d]/60">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#8a5a2b] text-white flex items-center justify-center font-bold text-xs">١</span>
                  <p>
                    اضغط على زر <strong>المشاركة (Share)</strong> في شريط متصفح سفاري بالأسفل.
                  </p>
                </div>

                <div className="flex items-start gap-3 p-2.5 rounded-xl bg-gray-50 dark:bg-[#16191d]/60">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#8a5a2b] text-white flex items-center justify-center font-bold text-xs">٢</span>
                  <p>
                    اسحب القائمة لأسفل ثم اختر <span className="inline-flex items-center gap-1 font-bold text-[#2f6f62] dark:text-[#5cc2ae]"><PlusSquare className="w-4 h-4" /> إضافة إلى الصفحة الرئيسية</span>.
                  </p>
                </div>

                <div className="flex items-start gap-3 p-2.5 rounded-xl bg-gray-50 dark:bg-[#16191d]/60">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#8a5a2b] text-white flex items-center justify-center font-bold text-xs">٣</span>
                  <p>
                    اضغط <strong>إضافة (Add)</strong> في أعلى الزاوية. سيظهر التطبيق على شاشتك الرئيسية كأي تطبيق رسمي!
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#8a5a2b] py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#724a23] active:scale-98 transition"
              >
                فهمت، حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  // Fallback trigger that explains manual install cleanly without window.alert
  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className="hidden sm:flex items-center gap-1.5 rounded-xl border border-[#8a5a2b]/30 bg-[#8a5a2b]/5 text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/15 active:scale-95 text-xs font-semibold px-2.5 py-2 min-h-[40px] transition cursor-pointer"
        title="تثبيت التطبيق"
      >
        <Download className="w-3.5 h-3.5" />
        <span>تثبيت</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#20252b] p-5 shadow-2xl border border-[#e5e1d8] dark:border-[#333a42] text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#e5e1d8] dark:border-[#333a42] mb-3">
              <h3 className="text-sm font-bold text-[#8a5a2b] dark:text-[#d9a066]">
                تثبيت التطبيق على جهازك
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-[#16191d] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#6b7280] dark:text-[#9aa3ad] leading-relaxed">
              يمكنك تثبيت هذا التطبيق عبر قائمة المتصفح ثم اختيار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-xl bg-[#8a5a2b] py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              حسناً
            </button>
          </div>
        </div>
      )}
    </>
  );
};
