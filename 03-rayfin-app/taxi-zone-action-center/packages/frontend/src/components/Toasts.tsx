import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';

import type { Toast } from '@/hooks/use-toasts';
import { cn } from '@/lib/utils';

export function Toasts({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-600 z-50 flex flex-col items-center gap-200 px-400">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex max-w-xl items-center gap-300 rounded-xl border bg-popover px-400 py-300 text-300 text-popover-foreground shadow-[0_12px_40px_rgb(0_0_0/0.35)]',
              toast.tone === 'error' ? 'border-negative/50' : 'border-border'
            )}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="icon-size-200 shrink-0 text-positive" aria-hidden="true" />
            ) : toast.tone === 'error' ? (
              <TriangleAlert className="icon-size-200 shrink-0 text-negative" aria-hidden="true" />
            ) : (
              <Info className="icon-size-200 shrink-0 text-highlight" aria-hidden="true" />
            )}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss"
              className="ml-200 cursor-pointer rounded-md p-100 text-muted-foreground hover:text-foreground"
            >
              <X className="icon-size-150" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
