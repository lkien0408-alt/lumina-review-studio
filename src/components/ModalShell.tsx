import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { SPRING_SNAPPY } from './MotionPrimitives';

/**
 * Shared exact modal dimensions so switching between Login/Profile, Settings,
 * Video Preview, Livestream Setup, and Group Room modals never causes jarring layout jumps.
 */
export const UNIFIED_MODAL_PANEL_CLASS =
  'apple-card w-full max-w-[740px] h-[min(640px,86vh)] flex flex-col overflow-hidden shadow-[var(--shadow-float)] border border-[var(--border-strong)] relative my-auto';

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  zIndexClass?: string;
  children: ReactNode;
}

export function ModalShell({
  open,
  onClose,
  zIndexClass = 'z-[60]',
  children,
}: ModalShellProps) {
  const modalTree = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-md overflow-y-auto`}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.955, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.955, y: 14 }}
            transition={SPRING_SNAPPY}
            onClick={(e) => e.stopPropagation()}
            className={UNIFIED_MODAL_PANEL_CLASS}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalTree, document.body);
  }
  return modalTree;
}
