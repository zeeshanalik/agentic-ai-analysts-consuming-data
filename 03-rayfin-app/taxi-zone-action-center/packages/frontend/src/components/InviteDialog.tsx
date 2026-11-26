import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, X } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui';

function QrCode({ text, size }: { text: string; size: number }) {
  const { d, count } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const modules = qr.getModuleCount();
    let path = '';
    for (let row = 0; row < modules; row++) {
      for (let col = 0; col < modules; col++) {
        if (qr.isDark(row, col)) path += `M${col} ${row}h1v1h-1z`;
      }
    }
    return { d: path, count: modules };
  }, [text]);
  return (
    <svg viewBox={`-3 -3 ${count + 6} ${count + 6}`} width={size} height={size} role="img" aria-label={`QR code for ${text}`} shapeRendering="crispEdges">
      <rect x={-3} y={-3} width={count + 6} height={count + 6} rx={2} className="fill-white" />
      <path d={d} className="fill-black" />
    </svg>
  );
}

/** Shows the join link as a QR code so people in the room can add actions from their phones. */
export function InviteDialog({ open, onClose, count }: { open: boolean; onClose: () => void; count: number }) {
  const dialog = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/join`;

  useEffect(() => {
    if (!open) return;
    dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="invite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 p-600 backdrop-blur"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-title"
            tabIndex={-1}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onClick={(event) => event.stopPropagation()}
            className="relative flex w-full max-w-xl flex-col items-center rounded-3xl border border-border bg-card px-1000 py-800 text-center outline-none"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="absolute top-400 right-400 inline-flex size-1000 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="icon-size-200" />
            </button>
            <p className="eyebrow">Taxi Zone Action Center</p>
            <h2 id="invite-title" className="mt-200 font-heading text-hero-900 leading-hero-900 font-semibold tracking-tight">
              Join the room
            </h2>
            <p className="mt-200 text-400 text-muted-foreground">Scan with your phone, sign in with your work account and add an action.</p>
            <div className="mt-600 rounded-2xl bg-white p-300">
              <QrCode text={url} size={300} />
            </div>
            <p className="num mt-500 text-400 font-medium break-all">{url}</p>
            <div className="mt-500 flex items-center gap-300">
              <Button onClick={() => void copy()}>
                {copied ? <Check className="icon-size-200 text-positive" aria-hidden="true" /> : <Copy className="icon-size-200" aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy link'}
              </Button>
              <span className="text-300 text-muted-foreground">
                <span className="num font-semibold text-foreground">{count}</span> from the room today
              </span>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
