// The keyboard of a video on YouTube, as far as a replay without sound has a use for it.
import { useEffect, useEffectEvent, type RefObject } from 'react';

export interface KeyActions {
  toggle: () => void;
  /** Goes back or forth by this many ms. */
  jump: (ms: number) => void;
  /** Goes to this share of the round, from 0 to 1. */
  go: (share: number) => void;
  /** One sample of the replay back or forth, while paused. */
  frame: (direction: -1 | 1) => void;
  faster: (direction: -1 | 1) => void;
  round: (direction: -1 | 1) => void;
  fullScreen: () => void;
  follow: () => void;
  help: () => void;
}

/** What a key does; Shift is part of the key. */
function actionOf(key: string, actions: KeyActions) {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(key)?.[1];
  if (digit) return () => actions.go(Number(digit) / 10);
  const known: Record<string, () => void> = {
    Space: actions.toggle,
    KeyF: actions.fullScreen,
    KeyC: actions.follow,
    'Shift+Slash': actions.help,
    KeyK: actions.toggle,
    ArrowLeft: () => actions.jump(-5000),
    ArrowRight: () => actions.jump(5000),
    KeyJ: () => actions.jump(-10_000),
    KeyL: () => actions.jump(10_000),
    Home: () => actions.go(0),
    End: () => actions.go(1),
    Comma: () => actions.frame(-1),
    Period: () => actions.frame(1),
    'Shift+Comma': () => actions.faster(-1),
    'Shift+Period': () => actions.faster(1),
    'Shift+KeyP': () => actions.round(-1),
    'Shift+KeyN': () => actions.round(1),
  };
  return known[key];
}

/** Whether enough of the player is on the screen for the keys to be meant for it. */
function inView(player: HTMLElement) {
  const { top, bottom, height } = player.getBoundingClientRect();
  return Math.min(bottom, innerHeight) - Math.max(top, 0) >= Math.min(height, innerHeight) / 2;
}

/** Listens for the keys of the player while it is on the screen and the focus is in it or nowhere. */
export function useKeys(player: RefObject<HTMLElement | null>, actions: KeyActions) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const action = actionOf(`${event.shiftKey ? 'Shift+' : ''}${event.code}`, actions);
    if (!action) return;
    // Anywhere else the keys are whatever has the focus's: a field, a button, a menu.
    const target = event.target as HTMLElement;
    const box = player.current;
    if (!box || (target !== document.body && !box.contains(target)) || !inView(box)) return;
    // Or the page scrolls, and what is in focus takes the key as well.
    event.preventDefault();
    event.stopPropagation();
    // A held key goes on, except the ones that would flicker between playing and paused.
    const once = action === actions.toggle || action === actions.fullScreen || action === actions.follow;
    if (event.type === 'keydown' && !(event.repeat && once)) action();
  });

  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listen, true);
    window.addEventListener('keyup', listen, true);
    return () => {
      window.removeEventListener('keydown', listen, true);
      window.removeEventListener('keyup', listen, true);
    };
  }, []);
}
