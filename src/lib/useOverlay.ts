import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

interface OverlayEntry {
  token: symbol;
}

const overlayStack: OverlayEntry[] = [];
let previousBodyOverflow: string | null = null;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.tabIndex !== -1 &&
      !element.hasAttribute('hidden') &&
      element.getClientRects().length > 0,
  );
}

// Remember what was focused before a dialog opened, so focus can return there
// on close. Dialogs move focus to their first control (autoFocus) during commit,
// before passive effects run, so the history is tracked continuously.
const focusHistory: HTMLElement[] = [];
const MAX_FOCUS_HISTORY = 40;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'focusin',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const existing = focusHistory.indexOf(target);
      if (existing >= 0) focusHistory.splice(existing, 1);
      focusHistory.push(target);
      if (focusHistory.length > MAX_FOCUS_HISTORY) focusHistory.shift();
    },
    true,
  );
}

function restorePreviousFocus(): void {
  for (let index = focusHistory.length - 1; index >= 0; index -= 1) {
    const candidate = focusHistory[index];
    if (!candidate.isConnected) continue;
    candidate.focus({ preventScroll: true });
    if (document.activeElement === candidate) return;
  }
}

/**
 * Shared dialog behavior: locks page scroll, closes on Escape, keeps Tab focus
 * inside the dialog, restores focus on close, and makes sure Escape only closes
 * the top-most overlay when dialogs are stacked.
 */
export function useOverlay<T extends HTMLElement>(
  open: boolean,
  onClose: () => void,
  dialogRef?: RefObject<T | null>,
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dialogRefRef = useRef(dialogRef);
  dialogRefRef.current = dialogRef;

  useEffect(() => {
    if (!open) return;
    const token = Symbol('overlay');
    overlayStack.push({ token });
    if (overlayStack.length === 1) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (overlayStack[overlayStack.length - 1]?.token !== token) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;
      const root = dialogRefRef.current?.current;
      if (!root) return;

      const focusable = getFocusable(root);
      const current = document.activeElement as HTMLElement | null;
      const inside = current !== null && root.contains(current);

      if (focusable.length === 0) {
        event.preventDefault();
        root.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey) {
        if (!inside || current === first || current === root) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const index = overlayStack.findIndex((entry) => entry.token === token);
      if (index >= 0) overlayStack.splice(index, 1);
      if (overlayStack.length === 0 && previousBodyOverflow !== null) {
        document.body.style.overflow = previousBodyOverflow;
        previousBodyOverflow = null;
      }

      // Wait until the commit settles: if closing this dialog immediately opened
      // another one (e.g. Edit → Delete confirmation), the new dialog owns focus.
      // When one dialog closes and reveals another underneath (Settings → Confirm),
      // focus returns to the control that opened it inside the remaining dialog.
      queueMicrotask(() => {
        if (overlayStack.length > index) return;
        restorePreviousFocus();
      });
    };
  }, [open]);
}
