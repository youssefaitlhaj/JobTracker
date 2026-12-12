// Light / dark theme. index.html applies the saved choice before first paint; this keeps it live.
import { useEffect, useState } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';
const media = matchMedia('(prefers-color-scheme: dark)');

const getPref = (): ThemePref => (localStorage.getItem('theme') as ThemePref | null) ?? 'system';

function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = dark ? '#0E0E10' : '#F6F6F3';
}

// Follow the phone/computer setting while on "system".
media.addEventListener('change', () => apply(getPref()));

export function useTheme(): [ThemePref, (p: ThemePref) => void] {
  const [pref, setPref] = useState(getPref);
  useEffect(() => apply(pref), [pref]);
  return [pref, (p) => { localStorage.setItem('theme', p); setPref(p); }];
}
