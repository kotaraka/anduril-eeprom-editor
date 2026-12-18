// A small popup with rounded corners that shows how a setting is changed on the light,
// while the mouse rests on its controls (see core/howto.ts).
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { MENU_NOTE, usesMenu } from './core/howto';

const DELAY = 2500;   // ms the mouse rests before the popup shows

/** The left menu's "Show Anduril UI Commands" switch, kept between visits (off at first). */
const KEY = 'reforge.showUiCommands';
let enabled = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
export const uiCommandsOn = () => enabled;
export function setUiCommands(on: boolean) {
  enabled = on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* this visit only */ }
}

export function HowTip(p: { text: string | null; children: ComponentChildren; class?: string }) {
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean } | null>(null);
  const timer = useRef<number>(0);
  const box = useRef<HTMLDivElement>(null);
  if (!p.text) return <div class={p.class}>{p.children}</div>;
  const show = () => {
    clearTimeout(timer.current);
    if (!enabled) return;
    timer.current = window.setTimeout(() => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const w = Math.min(380, innerWidth - 16);
      const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
      const above = r.bottom + 170 > innerHeight && r.top > 190;   // no room below: show it above
      setPos({ left, top: above ? r.top - 8 : r.bottom + 8, above });
    }, DELAY);
  };
  const hide = () => { clearTimeout(timer.current); setPos(null); };
  return (
    <div class={p.class} ref={box} onMouseEnter={show} onMouseLeave={hide} onMouseDown={hide}>
      {p.children}
      {pos && (
        <div class={'howtip' + (pos.above ? ' above' : '')} role="tooltip"
          style={{ left: pos.left + 'px', top: pos.top + 'px' }}>
          <div class="howtiphead">On the light</div>
          <div>{p.text}</div>
          {usesMenu(p.text) && <div class="howtipnote">{MENU_NOTE}</div>}
        </div>
      )}
    </div>
  );
}
