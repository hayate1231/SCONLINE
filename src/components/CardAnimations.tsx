import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Card } from '../game/types';
import { PlayingCardView } from './PlayingCard';

export interface DealFlightItem {
  flightId: string;
  card: Card;
  isFaceDown: boolean;
  delayMs?: number;
  durationMs?: number;
}

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ActiveFlight {
  key: string;
  flightId: string;
  card: Card;
  isFaceDown: boolean;
  fromRect: RectBox;
  toRect: RectBox;
  delayMs: number;
  durationMs: number;
}

export interface TableCardAnimatorActions {
  setDeckElement: (el: HTMLElement | null) => void;
  registerSlot: (flightId: string, el: HTMLElement | null) => void;
  trackDealCards: (items: DealFlightItem[]) => void;
  markSeenWithoutFlight: (flightIds: string[]) => void;
  resetAnimator: () => void;
}

const EMPTY_HIDDEN = new Set<string>();

const TableCardAnimatorActionsContext = createContext<TableCardAnimatorActions | null>(null);
const TableCardAnimatorHiddenContext = createContext<Set<string>>(EMPTY_HIDDEN);

export function useOptionalTableCardAnimator(): TableCardAnimatorActions | null {
  return useContext(TableCardAnimatorActionsContext);
}

export function useTableCardHiddenIds(): Set<string> {
  return useContext(TableCardAnimatorHiddenContext);
}

function toRectBox(rect: DOMRect): RectBox {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

export const TableCardAnimatorProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const deckElRef = useRef<HTMLElement | null>(null);
  const slotElsRef = useRef<Map<string, HTMLElement>>(new Map());
  const seenIdsRef = useRef<Set<string>>(new Set());
  const pendingTimersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  const [hiddenIds, setHiddenIds] = useState<Set<string>>(EMPTY_HIDDEN);
  const [flights, setFlights] = useState<ActiveFlight[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    const timers = pendingTimersRef.current;
    return () => {
      mountedRef.current = false;
      timers.forEach((id) => window.clearTimeout(id));
      timers.length = 0;
    };
  }, []);

  const setDeckElement = useCallback((el: HTMLElement | null) => {
    deckElRef.current = el;
  }, []);

  const registerSlot = useCallback((flightId: string, el: HTMLElement | null) => {
    if (!flightId) return;
    if (el) {
      slotElsRef.current.set(flightId, el);
    } else {
      slotElsRef.current.delete(flightId);
    }
  }, []);

  const revealFlightIds = useCallback((idsToReveal: string[], flightKeysToRemove: string[]) => {
    if (!mountedRef.current) return;
    if (idsToReveal.length > 0) {
      setHiddenIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const id of idsToReveal) {
          if (next.delete(id)) changed = true;
        }
        return changed ? next : prev;
      });
    }
    if (flightKeysToRemove.length > 0) {
      const removeSet = new Set(flightKeysToRemove);
      setFlights((prev) => prev.filter((f) => !removeSet.has(f.key)));
    }
  }, []);

  const markSeenWithoutFlight = useCallback((flightIds: string[]) => {
    for (const id of flightIds) {
      if (id) seenIdsRef.current.add(id);
    }
    if (flightIds.length > 0) {
      setHiddenIds((prev) => {
        if (prev.size === 0) return prev;
        let changed = false;
        const next = new Set(prev);
        for (const id of flightIds) {
          if (next.delete(id)) changed = true;
        }
        return changed ? next : prev;
      });
    }
  }, []);

  const resetAnimator = useCallback(() => {
    pendingTimersRef.current.forEach((id) => window.clearTimeout(id));
    pendingTimersRef.current = [];
    seenIdsRef.current.clear();
    setHiddenIds((prev) => (prev.size === 0 ? prev : EMPTY_HIDDEN));
    setFlights((prev) => (prev.length === 0 ? prev : []));
  }, []);

  const trackDealCards = useCallback(
    (items: DealFlightItem[]) => {
      const fresh = items.filter((item) => item.flightId && !seenIdsRef.current.has(item.flightId));
      if (fresh.length === 0) return;

      for (const item of fresh) {
        seenIdsRef.current.add(item.flightId);
      }

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) return;

      const freshIds = fresh.map((f) => f.flightId);
      setHiddenIds((prev) => {
        const next = new Set(prev);
        for (const id of freshIds) next.add(id);
        return next;
      });

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (!mountedRef.current) return;

          const deckEl = deckElRef.current;
          const deckRect = deckEl ? deckEl.getBoundingClientRect() : null;
          if (!deckRect || deckRect.width <= 0 || deckRect.height <= 0) {
            revealFlightIds(freshIds, []);
            return;
          }

          const fromBox = toRectBox(deckRect);
          const launched: ActiveFlight[] = [];
          const unmappedIds: string[] = [];

          fresh.forEach((item, i) => {
            const slotEl = slotElsRef.current.get(item.flightId);
            const targetRect = slotEl ? slotEl.getBoundingClientRect() : null;
            if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
              unmappedIds.push(item.flightId);
              return;
            }
            const delayMs = item.delayMs ?? i * 35;
            const durationMs = item.durationMs ?? 300;
            const key = `${item.flightId}_${Date.now()}_${i}`;
            launched.push({
              key,
              flightId: item.flightId,
              card: item.card,
              isFaceDown: item.isFaceDown,
              fromRect: fromBox,
              toRect: toRectBox(targetRect),
              delayMs,
              durationMs,
            });
          });

          if (unmappedIds.length > 0) {
            revealFlightIds(unmappedIds, []);
          }

          if (launched.length === 0) return;

          setFlights((prev) => [...prev, ...launched]);

          for (const flight of launched) {
            const timerId = window.setTimeout(() => {
              revealFlightIds([flight.flightId], [flight.key]);
            }, flight.delayMs + flight.durationMs + 35);
            pendingTimersRef.current.push(timerId);
          }
        });
      });
    },
    [revealFlightIds]
  );

  // Actions object is 100% referentially stable across renders so effects & ref callbacks never loop
  const actions = useMemo<TableCardAnimatorActions>(
    () => ({
      setDeckElement,
      registerSlot,
      trackDealCards,
      markSeenWithoutFlight,
      resetAnimator,
    }),
    [setDeckElement, registerSlot, trackDealCards, markSeenWithoutFlight, resetAnimator]
  );

  return (
    <TableCardAnimatorActionsContext.Provider value={actions}>
      <TableCardAnimatorHiddenContext.Provider value={hiddenIds}>
        {children}
      </TableCardAnimatorHiddenContext.Provider>
      <TableCardFlightOverlay flights={flights} />
    </TableCardAnimatorActionsContext.Provider>
  );
};

const FlyingCardNode: React.FC<{ flight: ActiveFlight }> = ({ flight }) => {
  const [inFlight, setInFlight] = useState(false);

  useLayoutEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setInFlight(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, []);

  const { fromRect, toRect, delayMs, durationMs } = flight;
  const dx = toRect.left - fromRect.left;
  const dy = toRect.top - fromRect.top;
  const scaleX = toRect.width / Math.max(1, fromRect.width);
  const scaleY = toRect.height / Math.max(1, fromRect.height);

  return (
    <div
      style={{
        position: 'fixed',
        left: `${fromRect.left}px`,
        top: `${fromRect.top}px`,
        width: `${fromRect.width}px`,
        height: `${fromRect.height}px`,
        transformOrigin: 'top left',
        transform: inFlight
          ? `translate3d(${dx}px, ${dy}px, 0) scale(${scaleX}, ${scaleY})`
          : 'translate3d(0px, 0px, 0) scale(1, 1)',
        opacity: inFlight ? 1 : 0.85,
        transition: `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, opacity ${Math.round(
          durationMs * 0.35
        )}ms ease-out ${delayMs}ms`,
        willChange: 'transform, opacity',
        pointerEvents: 'none',
      }}
    >
      <PlayingCardView
        card={flight.card}
        isFaceDown={flight.isFaceDown}
        isSelected={false}
        isSelectable={false}
        widthPx={Math.round(fromRect.width)}
      />
    </div>
  );
};

const TableCardFlightOverlay: React.FC<{ flights: ActiveFlight[] }> = ({ flights }) => {
  if (flights.length === 0) return null;
  return (
    <div className="fixed inset-0 z-50 pointer-events-none overflow-hidden" aria-hidden="true">
      {flights.map((flight) => (
        <FlyingCardNode key={flight.key} flight={flight} />
      ))}
    </div>
  );
};
