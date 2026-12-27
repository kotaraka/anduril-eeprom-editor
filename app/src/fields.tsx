// Editors for each kind of setting.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Build, Settings, Value } from './core/maps';
import { TabIcon } from './icons';
import { HowTip } from './howtip';
import { rampHowTo } from './core/howto';
import {
  AW2016_ROWS, COLOR_SWATCH, PATTERN_HELP, aux1Join, aux1Patterns, aux1Split,
  auxColors, auxPatterns, auxrgbJoin, auxrgbSplit, channels, d4kHueText, rampSize, stepLevels, strobesInOrder,
  voltCorr, type FieldMeta,
} from './core/catalog';

export interface FieldProps {
  build: Build;
  meta: FieldMeta;
  value: Value;
  def: Value;
  raw: string;
  set: (v: Value) => void;
  all: Settings;
}

const same = (a: Value, b: Value) => JSON.stringify(a) === JSON.stringify(b);

function Num(p: { value: number; min: number; max: number; onInput: (v: number) => void;
  label: string; changed?: boolean; disabled?: boolean; width?: number; cls?: string }) {
  return (
    <input type="number" class={'num' + (p.changed ? ' changed' : '') + (p.cls ? ' ' + p.cls : '')} value={p.value}
      min={p.min} max={p.max} aria-label={p.label} disabled={p.disabled}
      style={p.width ? { width: p.width + 'px' } : undefined}
      onInput={(e) => {
        const v = parseInt((e.target as HTMLInputElement).value, 10);
        if (!Number.isNaN(v)) p.onInput(Math.max(p.min, Math.min(p.max, v)));
      }} />
  );
}

function Sel(p: { value: number; options: { value: number; label: string }[];
  onChange: (v: number) => void; label: string; changed?: boolean }) {
  const known = p.options.some((o) => o.value === p.value);
  return (
    <select class={p.changed ? 'changed' : ''} aria-label={p.label} value={p.value}
      onChange={(e) => p.onChange(parseInt((e.target as HTMLSelectElement).value, 10))}>
      {!known && <option value={p.value}>Unknown ({p.value})</option>}
      {p.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

const ARR3 = ['Smooth', 'Stepped', 'Simple UI'];

/** Picture of the ramp style, drawn inside its drop-down: a diagonal for smooth, steps for stepped. */
const RampIcon = ({ stepped }: { stepped: boolean }) => (
  <svg class="rampicon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d={stepped ? 'M3 20H7V15H12V10H17V5H21' : 'M4 20L20 4'} fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
);

export function FieldEditor(props: FieldProps): JSX.Element | null {
  const { build: b, meta: m, value: v, def: d, set } = props;
  const changed = !same(v, d);
  const rs = rampSize(b);
  switch (m.kind) {
    case 'bool': {
      const on = m.invert ? v === 0 : v !== 0;
      return (
        <label class="check">
          <input type="checkbox" checked={on}
            onChange={(e) => {
              const c = (e.target as HTMLInputElement).checked;
              set(m.invert ? (c ? 0 : 1) : (c ? 1 : 0));
            }} />
          {on ? 'On' : 'Off'}
        </label>
      );
    }
    case 'select': {
      const sel = <Sel value={v as number} options={m.options!(b)} onChange={set} label={m.label} changed={changed} />;
      return m.key === 'ramp_style'
        ? <span class="rampsel"><RampIcon stepped={v === 1} />{sel}</span>
        : sel;
    }
    case 'number':
      return (
        <span class="inline">
          <Num value={v as number} min={m.min!(b)} max={m.max!(b)} onInput={set} label={m.label} changed={changed} />
          {m.unit && <span class="unit">{m.unit}</span>}
        </span>
      );
    case 'temp': {
      const lo = m.min!(b), hi = m.max!(b), x = v as number, dv = d as number;
      const pos = (t: number) => `${((Math.min(hi, Math.max(lo, t)) - lo) / (hi - lo)) * 100}%`;
      // pastel blue below 40 °C, green 40-50, red above 50
      const bg = `linear-gradient(90deg, #BFDBFE 0, #BFDBFE ${pos(40)}, #BBF7D0 ${pos(40)}, #BBF7D0 ${pos(50)}, #FECACA ${pos(50)}, #FECACA 100%)`;
      return (
        <span class="inline">
          <Num value={x} min={lo} max={hi} onInput={set} label={m.label} changed={changed} />
          <span class="unit">°C</span>
          <span class="tempwrap">
            {/* the thumb center travels from 8px to width-8px, not edge to edge */}
            <span class="tempdef" style={{ left: `calc(8px + (100% - 16px) * ${(Math.min(hi, Math.max(lo, dv)) - lo) / (hi - lo)})` }}
              title={`Default ${dv} °C`} />
            <input type="range" class="temp" min={lo} max={hi} value={x} style={{ background: bg }}
              aria-label={`${m.label} slider`} onInput={(e) => set(+(e.target as HTMLInputElement).value)} />
            <span class="tempscale"><span>{lo}</span><span>{hi}</span></span>
          </span>
        </span>
      );
    }
    case 'level':
      return <Num value={v as number} min={m.min?.(b) ?? 1} max={m.max?.(b) ?? rs} onInput={set} label={m.label} changed={changed} />;
    case 'optlevel': {
      const on = (v as number) > 0;
      return (
        <span class="inline">
          <label class="check">
            <input type="checkbox" checked={on}
              onChange={(e) => set((e.target as HTMLInputElement).checked ? Math.round(rs / 2) : 0)} />
            Use fixed level
          </label>
          <Num value={v as number} min={on ? 1 : 0} max={rs} onInput={set} label={m.label}
            changed={changed} disabled={!on} />
        </span>
      );
    }
    case 'never': {
      const never = v === 255;
      return (
        <span class="inline">
          <Num value={never ? rs : (v as number)} min={0} max={rs} onInput={set} label={m.label}
            changed={changed} disabled={never} />
          <label class="check">
            <input type="checkbox" checked={never}
              onChange={(e) => set((e.target as HTMLInputElement).checked ? 255 : (d === 255 ? rs : (d as number)))} />
            Never
          </label>
        </span>
      );
    }
    case 'levels3': case 'steps3': {
      const arr = v as number[], darr = d as number[];
      return (
        <div class="grid3">
          {arr.map((x, i) => (
            <label key={i} class="stack">
              <span class="sub">{ARR3[i] ?? `#${i + 1}`} <span class="dim">({darr[i]})</span></span>
              {m.kind === 'steps3' && i === 0 ? (
                <Sel value={x} label={`${ARR3[i]} ramp speed`} changed={x !== darr[i]}
                  options={[1, 2, 3, 4].map((n) => ({ value: n, label: n === 1 ? 'Full speed' : `1/${n} speed` }))}
                  onChange={(n) => set(arr.map((y, j) => (j === i ? n : y)))} />
              ) : (
                <Num value={x} min={1} max={rs} label={`${ARR3[i]} ${m.label}`} changed={x !== darr[i]}
                  onInput={(n) => set(arr.map((y, j) => (j === i ? n : y)))} />
              )}
            </label>
          ))}
        </div>
      );
    }
    case 'tintstyle': {
      const x = v as number;
      const opts = [
        { value: 0, label: 'Smooth (any blend)' },
        { value: 1, label: 'Middle tint only' },
        { value: 2, label: 'Extreme tints only' },
      ];
      return (
        <span class="inline">
          <Sel value={Math.min(x, 3)} label={m.label} changed={changed}
            options={[...opts, { value: 3, label: 'Stepped' }]}
            onChange={(n) => set(n === 3 ? Math.max(3, x) : n)} />
          {x >= 3 && <><Num value={x} min={3} max={255} label="Tint steps" onInput={set} /><span class="unit">steps</span></>}
        </span>
      );
    }
    case 'voltcorr': {
      const vc = voltCorr(b);
      const volts = ((v as number) - vc.center) * vc.step;
      const options = [];
      for (let i = vc.min; i <= vc.max; i++) {
        const o = (i - vc.center) * vc.step;
        options.push({ value: i, label: `${o > 0 ? '+' : o < 0 ? '−' : '±'}${Math.abs(o).toFixed(2)} V` + (i === vc.center ? ' (none)' : '') });
      }
      return (
        <span class="inline">
          <Sel value={v as number} options={options} onChange={set} label={m.label} changed={changed} />
          <span class="dim">{volts === 0 ? '' : `stored ${v}`}</span>
        </span>
      );
    }
    case 'auxwhileon':
      return <Sel value={v as number} label={m.label} changed={changed} onChange={set}
        options={[{ value: 0, label: 'None' }, { value: 1, label: 'Button LED only' },
                  { value: 2, label: 'RGB aux only' }, { value: 3, label: 'Both' }]} />;
    case 'aw2016':
      return <Sel value={v as number} label={m.label} changed={changed} onChange={set}
        options={AW2016_ROWS.map((label, value) => ({ value, label: `${value} · ${label}` }))} />;
    case 'auxrgb':
      return <AuxRgb {...props} />;
    case 'aux1': {
      const pats = aux1Patterns(b);
      const cur = aux1Split(props.raw, v as number), dd = aux1Split(props.raw, d as number);
      const opts = pats.map((p) => ({ value: p.value, label: p.label }));
      return (
        <span class="inline">
          <span class="sub">Off</span>
          <Sel value={cur.off} options={opts} label="Button LED when off" changed={cur.off !== dd.off}
            onChange={(n) => set(aux1Join(props.raw, n, cur.lockout))} />
          <span class="sub">Lockout</span>
          <Sel value={cur.lockout} options={opts} label="Button LED in lockout" changed={cur.lockout !== dd.lockout}
            onChange={(n) => set(aux1Join(props.raw, cur.off, n))} />
        </span>
      );
    }
    case 'chanselect': {
      const ch = channels(b);
      return <Sel value={v as number} label={m.label} changed={changed} onChange={set}
        options={ch.map((c) => ({ value: c.value, label: c.label }))} />;
    }
    case 'chanmask': {
      const ch = channels(b);
      const mask = v as number;
      return (
        <div class="chips">
          {ch.map((c) => {
            const on = ((mask >> c.value) & 1) === 1;
            return (
              <label key={c.value} class={'chip' + (on ? ' on' : '')}>
                <input type="checkbox" checked={on}
                  onChange={() => {
                    const n = mask ^ (1 << c.value);
                    if (n) set(n);
                  }} />
                {c.label}
              </label>
            );
          })}
        </div>
      );
    }
    case 'chanargs': {
      const arr = v as number[], darr = d as number[];
      const ch = channels(b).filter((c) => c.argKind !== 'none' || arr[c.value] !== darr[c.value]);
      if (!ch.length) return <span class="dim">No channel on this light uses a value.</span>;
      return (
        <div class="stack gap">
          {ch.map((c) => (
            <div key={c.value} class={'argrow' + (c.argKind === 'auto' ? ' argtop' : '')}>
              <span class="sub" style={{ minWidth: '150px' }}>{c.label}</span>
              {c.argKind === 'auto' ? (() => {
                // auto tint: blend runs 0 -> 255 up the ramp; 0 is all on the first
                // channel (calc_2ch_blend "warm" = Ch.1), 255 all on the second
                const short = (x?: { label: string }) => x ? x.label.replace(/^Channel (\d)$/, 'Ch.$1') : '?';
                const all = channels(b), first = short(all[0]), second = short(all[1]);
                const rev = (arr[c.value] & 0x40) !== 0;
                return (
                  <span class="stack" style={{ gap: '6px' }}>
                    <span class="unit autoorder">{rev ? second : first} (ramp bottom) → {rev ? first : second} (ramp top)</span>
                    <label class="check">
                      <input type="checkbox" checked={rev}
                        onChange={() => set(arr.map((y, j) => (j === c.value ? y ^ 0x40 : y)))} />
                      Reversed (3H on the light flips it)
                    </label>
                  </span>
                );
              })() : c.argKind === 'none' || c.argKind === 'unknown' ? (
                <span class="dim small">{c.argKind === 'none' ? 'not used by this channel' : 'raw value'}</span>
              ) : (
              (() => {
                const cycle = c.argKind === 'hue' && !(c.flags & 2) && channels(b).some((x) => x.name === 'CM_MAIN2');
                const slider = (
                  <input type="range" min={0} max={255} value={arr[c.value]}
                    class={cycle ? 'chcycle' : c.argKind === 'hue' ? 'hue' : c.argKind === 'redmix' ? 'redmix' : 'tint'}
                    aria-label={`${c.label} value`}
                    onInput={(e) => set(arr.map((y, j) => j === c.value ? +(e.target as HTMLInputElement).value : y))} />
                );
                return cycle ? (
                  <span class="cyclewrap">
                    {slider}
                    <span class="cycleticks" aria-hidden="true">
                      {[['1', 0], ['1+2', 43], ['2', 86], ['2+3', 128], ['3', 171], ['3+1', 214], ['1', 255]].map(([t, v]) => (
                        <span key={String(v)} style={{ left: `${(Number(v) / 255) * 100}%` }}>{t}</span>
                      ))}
                    </span>
                  </span>
                ) : slider;
              })()
              )}
              {c.argKind === 'auto' ? null : (
                <Num value={arr[c.value]} min={0} max={255} label={`${c.label} value`} width={72}
                  changed={arr[c.value] !== darr[c.value]}
                  onInput={(n) => set(arr.map((y, j) => (j === c.value ? n : y)))} />
              )}
              {c.argKind === 'redmix' && <span class="unit">{Math.round(arr[c.value] / 2.55)}% red</span>}
              {c.argKind === 'hue' && (c.flags & 2
                ? <span class="swatch" style={{ background: `hsl(${Math.round(arr[c.value] / 256 * 360)} 100% 50%)` }} />
                : c.name === 'CM_HSV' && channels(b).some((x) => x.name === 'CM_MAIN2')
                  ? <span class="unit">{d4kHueText(arr[c.value])}</span> : null)}
            </div>
          ))}
        </div>
      );
    }
    case 'strobechans': {
      const sb = strobesInOrder(b), ch = channels(b);
      const arr = v as number[], darr = d as number[];
      return (
        <div class="stack gap">
          {sb.map((s) => {
            if (s.value >= arr.length) return null;
            const police = s.name === 'police_color_strobe_e' ? b.traits.police : null;
            if (police) {
              const name = (n: string) =>
                n === 'CM_AUXRED' ? <b style={{ color: '#DC2626' }}>Aux RED</b>
                : n === 'CM_AUXBLU' ? <b style={{ color: '#1D4ED8' }}>Aux BLUE</b>
                : <b>{ch.find((c) => c.name === n)?.label ?? n.replace(/^CM_/, '')}</b>;
              return (
                <div key={s.value} class="argrow">
                  <span class="sub" style={{ minWidth: '150px' }}>{s.label}</span>
                  <span class="stack" style={{ gap: '6px' }}>
                    <span class="dim small">Fixed in the firmware: alternates {name(police[0])} and {name(police[1])}. The stored channel is not used.</span>
                    {arr[s.value] >= ch.length && (() => {
                      // the firmware still loads this slot before switching to its own
                      // channels, so an invalid number is worth fixing
                      const fixTo = darr[s.value] < ch.length ? darr[s.value] : 0;
                      return (
                        <span class="inline">
                          <span class="bang" style={{ marginTop: 0 }} aria-label="Needs a valid value">!</span>
                          <span class="small" style={{ color: '#991B1B' }}>Stored channel {arr[s.value]} doesn't exist on this light.</span>
                          <button type="button" class="btn small" onClick={() => set(arr.map((y, j) => (j === s.value ? fixTo : y)))}>
                            Fix (set to {ch[fixTo]?.label ?? fixTo})</button>
                        </span>
                      );
                    })()}
                  </span>
                </div>
              );
            }
            return (
              <div key={s.value} class="argrow">
                <span class="sub" style={{ minWidth: '150px' }}>{s.label}</span>
                <Sel value={arr[s.value]} label={`${s.label} channel`} changed={arr[s.value] !== darr[s.value]}
                  options={ch.map((c) => ({ value: c.value, label: c.label }))}
                  onChange={(n) => set(arr.map((y, j) => (j === s.value ? n : y)))} />
              </div>
            );
          })}
        </div>
      );
    }
    case 'strobedelays': {
      const arr = v as number[], darr = d as number[];
      const names = ['Party strobe', 'Tactical strobe'];
      return (
        <div class="stack gap">
          {arr.map((x, i) => (
            <div key={i} class="argrow">
              <span class="sub" style={{ minWidth: '150px' }}>{names[i] ?? `#${i + 1}`}</span>
              <Num value={x} min={8} max={255} label={`${names[i]} delay`} changed={x !== darr[i]}
                onInput={(n) => set(arr.map((y, j) => (j === i ? n : y)))} />
              <span class="unit">ms per cycle · ≈{(1000 / Math.max(x, 1)).toFixed(1)} Hz</span>
            </div>
          ))}
        </div>
      );
    }
    case 'tactical': {
      const sb = strobesInOrder(b);
      const arr = v as number[], darr = d as number[];
      return (
        <div class="stack gap">
          {arr.map((x, i) => {
            const isStrobe = x > rs;
            const si = isStrobe ? (x - rs - 1) % Math.max(sb.length, 1) : 0;
            const upd = (n: number) => set(arr.map((y, j) => (j === i ? n : y)));
            return (
              <div key={i} class="argrow">
                <span class="sub" style={{ minWidth: '80px' }}>{i + 1}H</span>
                <Sel value={isStrobe ? 1 : x === 0 ? 2 : 0} label={`Slot ${i + 1} type`} changed={x !== darr[i]}
                  options={[{ value: 0, label: 'Level' }, ...(sb.length ? [{ value: 1, label: 'Strobe' }] : []),
                            { value: 2, label: 'Nothing' }]}
                  onChange={(t) => upd(t === 0 ? Math.min(darr[i] || 50, rs) || 50 : t === 1 ? rs + 1 : 0)} />
                {!isStrobe && x > 0 && <Num value={x} min={1} max={rs} label={`Slot ${i + 1} level`} onInput={upd} />}
                {isStrobe && <Sel value={si} label={`Slot ${i + 1} strobe`}
                  options={sb.map((s) => ({ value: s.value, label: s.label }))}
                  onChange={(n) => upd(rs + 1 + n)} />}
              </div>
            );
          })}
        </div>
      );
    }
  }
  return null;
}

/** pattern cards + color swatches for an RGB aux byte */
function AuxRgb(props: FieldProps) {
  const { build: b, value: v, def: d, set } = props;
  const pats = auxPatterns(b), cols = auxColors(b);
  const cur = auxrgbSplit(v as number), dd = auxrgbSplit(d as number);
  // every pattern card gets the width of the widest one at its natural size
  // (the Blink card, "...~0.8 Hz"), so the space after the text matches the padding
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.setProperty('--pw', 'max-content');
    let w = 0;
    for (const c of Array.from(el.children) as HTMLElement[]) w = Math.max(w, c.getBoundingClientRect().width);
    if (w) el.style.setProperty('--pw', `${Math.ceil(w)}px`);
  }, [pats.length]);
  const pure = cols.filter((c) => !/disco|rainbow|voltage/.test(c.name));
  const effects = cols.filter((c) => /disco|rainbow|voltage/.test(c.name));
  const swatch = (c: typeof cols[number]) => (
    <button type="button" key={c.value} class={'sw' + (c.value === cur.color ? ' on' : '')}
      aria-pressed={c.value === cur.color} onClick={() => set(auxrgbJoin(cur.pattern, c.value))}>
      <span class="dot" style={{ background: COLOR_SWATCH[c.name] }} />
      {c.label}
    </button>
  );
  return (
    <div class="stack gap">
      <div class="patterns" role="radiogroup" aria-label="Pattern" ref={box}>
        {pats.map((p) => (
          <label key={p.value} class={'pattern' + (p.value === cur.pattern ? ' on' : '') +
            (p.value === cur.pattern && cur.pattern !== dd.pattern ? ' changed' : '')}>
            <span class="ptitle">
              <input type="radio" checked={p.value === cur.pattern}
                onChange={() => set(auxrgbJoin(p.value, cur.color))} />
              {p.label}
              <span class="pnum">{p.value}</span>
            </span>
            <PatternStrip name={p.name} />
            <span class="dim small">{PATTERN_HELP[p.name]}</span>
          </label>
        ))}
      </div>
      <div class="swatchrows" role="radiogroup" aria-label="Color">
        <div class="swatches">{pure.map(swatch)}</div>
        {effects.length > 0 && <div class="swatches">{effects.map(swatch)}</div>}
      </div>
      <span class="dim small mono">stored 0x{(v as number).toString(16).toUpperCase().padStart(2, '0')} ·
        default {pats.find((p) => p.value === dd.pattern)?.label} · {cols.find((c) => c.value === dd.color)?.label} (0x{(d as number).toString(16).toUpperCase().padStart(2, '0')})</span>
    </div>
  );
}

const FRAMES: Record<string, number[]> = {
  aux_off_e: Array(16).fill(0),
  aux_low_e: Array(16).fill(1),
  aux_high_e: Array(16).fill(2),
  aux_blinking_e: [2, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  aux_blinking_2_e: [1, 0, 0, 1, ...Array(12).fill(0)],
  aux_blinking_3_e: [1, ...Array(15).fill(0)],
  aux_aw2016_breathing_e: [0, 1, 1, 2, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
  aux_aw2016_breathing_fast_e: [0, 1, 2, 1, 0, 0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0],
  aux_aw2016_breathing_heavy_e: [0, 0, 1, 2, 2, 2, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0],
};

function PatternStrip({ name }: { name: string }) {
  const fr = FRAMES[name] ?? [];
  const w = 120 / Math.max(fr.length, 1);
  return (
    <svg width="120" height="18" viewBox="0 0 120 18" aria-hidden="true">
      <line x1="0" y1="16.5" x2="120" y2="16.5" stroke="#CFCAC0" />
      {fr.map((x, i) => x ? <rect key={i} x={i * w + 0.5} y={16 - (x === 1 ? 7 : 14)}
        width={Math.max(w - 1, 1)} height={x === 1 ? 7 : 14} rx="1" fill="currentColor" /> : null)}
    </svg>
  );
}

/** floor / ceiling / steps of one ramp, edited together */
export function RampGroup(p: { build: Build; idx: number; all: Settings; def: Settings;
  set: (k: string, v: Value) => void }) {
  const rs = rampSize(p.build);
  const get = (k: string) => (p.all[k] as number[])[p.idx];
  const dget = (k: string) => (p.def[k] as number[])[p.idx];
  const put = (k: string, n: number) => p.set(k, (p.all[k] as number[]).map((y, j) => (j === p.idx ? n : y)));
  const label = ['Smooth', 'Stepped', 'Simple UI'][p.idx];
  const [showLevels, setShowLevels] = useState(false);
  return (
    <div class="grid3 rampgrid">
      <HowTip text={rampHowTo(p.idx, 'floor', p.build)}>
      <label class="stack"><span class="sub">Floor <span class="dim">({dget('ramp_floors')})</span></span>
        <Num value={get('ramp_floors')} min={1} max={rs} label={`${label} floor`}
          changed={get('ramp_floors') !== dget('ramp_floors')} onInput={(n) => put('ramp_floors', n)} /></label>
      </HowTip>
      <HowTip text={rampHowTo(p.idx, 'ceiling', p.build)}>
      <label class="stack"><span class="sub">Ceiling <span class="dim">({dget('ramp_ceils')})</span></span>
        {/* a ceiling at the top of the ramp is turbo: it stands out */}
        <Num value={get('ramp_ceils')} min={1} max={rs} label={`${label} ceiling`} cls={get('ramp_ceils') === rs ? 'atturbo' : undefined}
          changed={get('ramp_ceils') !== dget('ramp_ceils')} onInput={(n) => put('ramp_ceils', n)} /></label>
      </HowTip>
      <HowTip text={rampHowTo(p.idx, 'steps', p.build)}>
      {p.idx === 0 ? (
        <label class="stack"><span class="sub">Speed <span class="dim">({dget('ramp_stepss') === 1 ? 'full' : `1/${dget('ramp_stepss')}`})</span></span>
          <Sel value={get('ramp_stepss')} label="Smooth ramp speed" changed={get('ramp_stepss') !== dget('ramp_stepss')}
            options={[1, 2, 3, 4].map((n) => ({ value: n, label: n === 1 ? 'Full speed' : `1/${n} speed` }))}
            onChange={(n) => put('ramp_stepss', n)} /></label>
      ) : (
        <label class="stack"><span class="sub">Steps <span class="dim">({dget('ramp_stepss')})</span></span>
            <span class="inline nowrap">
              <Num value={get('ramp_stepss')} min={1} max={rs} label={`${label} steps`}
                changed={get('ramp_stepss') !== dget('ramp_stepss')} onInput={(n) => put('ramp_stepss', n)} />
              {p.idx >= 1 && <button type="button" class="btn small" onClick={(e) => { e.preventDefault(); setShowLevels(true); }}><TabIcon id="info" cls="infoicon" />Ramp levels</button>}
            </span></label>
      )}
      </HowTip>
      {showLevels && <StepLevelsDialog title={p.idx === 2 ? 'Simple UI ramp levels' : 'Stepped ramp levels'} floor={get('ramp_floors')} ceil={get('ramp_ceils')} steps={get('ramp_stepss')}
        onClose={() => setShowLevels(false)} />}
    </div>
  );
}

const MAX_LINES = 30;

/** Which ramp level each step of a stepped ramp lands on (at most 30 lines). */
function StepLevelsDialog(p: { title: string; floor: number; ceil: number; steps: number; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') p.onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  const lv = stepLevels(p.floor, p.ceil, p.steps);
  // more than 30 steps: the first 29, then the last one
  const rows = lv.length <= MAX_LINES ? lv.map((l, i) => [i + 1, l])
    : [...lv.slice(0, MAX_LINES - 1).map((l, i) => [i + 1, l]), [lv.length, lv[lv.length - 1]]];
  const cut = lv.length > MAX_LINES;
  return (
    <div class="scrim" onClick={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <div class="dialog steplevels" role="dialog" aria-label={p.title}>
        <h2>{p.title}</h2>
        <p class="dim small">{p.steps === 1 ? `One step: halfway between floor ${p.floor} and ceiling ${p.ceil}.`
          : `${p.steps} steps from floor ${p.floor} to ceiling ${p.ceil}.`}{cut && ` Steps ${MAX_LINES}–${lv.length - 1} are not listed.`}</p>
        <table class="list">
          <thead><tr><th>Step</th><th>Ramp level</th></tr></thead>
          <tbody>{rows.map(([n, l], i) => (
            <tr key={n} class={cut && i === rows.length - 1 ? 'laststep' : ''}><td>{n}</td><td>{l}</td></tr>))}</tbody>
        </table>
        <div class="actions"><button class="btn" onClick={p.onClose}>Close</button></div>
      </div>
    </div>
  );
}
