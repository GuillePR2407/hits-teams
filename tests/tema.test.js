import { test, expect } from 'vitest';
import { tokensDesdeColor } from '../src/tema/tema.js';

test('tokens claro y oscuro distintos y bien formados', () => {
  const c = tokensDesdeColor('#20307a', false), o = tokensDesdeColor('#20307a', true);
  expect(c['--md-sys-color-primary']).toMatch(/^#[0-9a-f]{6}$/);
  expect(c['--md-sys-color-on-primary-container']).toBeDefined();
  expect(c['--md-sys-color-surface']).not.toBe(o['--md-sys-color-surface']);
});

test('todas las claves en kebab-case y todos los valores #rrggbb', () => {
  const c = tokensDesdeColor('#20307a', false);
  for (const [k, v] of Object.entries(c)) {
    expect(k).toMatch(/^--md-sys-color-[a-z]+(-[a-z]+)*$/);
    expect(v).toMatch(/^#[0-9a-f]{6}$/);
  }
});

test('incluye los roles surface-container en claro y oscuro', () => {
  const roles = ['lowest', 'low', '', 'high', 'highest'].map(n => `--md-sys-color-surface-container${n ? `-${n}` : ''}`);
  for (const oscuro of [false, true]) {
    const t = tokensDesdeColor('#20307a', oscuro);
    for (const r of roles) expect(t[r], r).toMatch(/^#[0-9a-f]{6}$/);
  }
  expect(tokensDesdeColor('#20307a', false)['--md-sys-color-surface-container-lowest']).toBe('#ffffff');
});
