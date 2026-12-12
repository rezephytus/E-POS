import {useEffect, useId, useRef} from 'react';

interface BackLayerEntry {
  id: string;
  priority: number;
  onClose: () => void;
}

const layers: BackLayerEntry[] = [];
const listeners = new Set<() => void>();

function notifyChange() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeBackLayers(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getBackLayerCount(): number {
  return layers.length;
}

export function popTopBackLayer(): boolean {
  if (layers.length === 0) return false;
  let bestIdx = layers.length - 1;
  for (let i = layers.length - 2; i >= 0; i--) {
    if (layers[i].priority > layers[bestIdx].priority) {
      bestIdx = i;
    }
  }
  layers[bestIdx].onClose();
  return true;
}

/**
 * Registers an open modal, drawer, form, or popover so the browser/mobile
 * hardware Back button closes it cleanly before navigating back a screen.
 * Priority levels:
 * - 10: Floating drawers / bottom sheets (e.g. expanded floating cart)
 * - 20: Modals and forms (e.g. stock entry, product/category form, edit price, staff form)
 * - 25: Card action menus
 * - 30: Popovers and detail dialogs stacked on top of forms/views (e.g. date picker, toast detail)
 */
export function useHardwareBack(
  isOpen: boolean,
  onClose: () => void,
  priority = 20,
) {
  const id = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const entry: BackLayerEntry = {
      id,
      priority,
      onClose: () => onCloseRef.current(),
    };
    layers.push(entry);
    notifyChange();
    return () => {
      const idx = layers.findIndex((item) => item.id === id);
      if (idx !== -1) {
        layers.splice(idx, 1);
        notifyChange();
      }
    };
  }, [isOpen, priority, id]);
}
