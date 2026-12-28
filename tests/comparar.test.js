import { test, expect } from 'vitest';
import { normalizar, variantes, distancia, tolerancia, acierta, sugerir } from '../src/juego-opening/comparar.js';

test('normalizar', () => {
  expect(normalizar('  Shingeki  no Kyojin!! ')).toBe('shingeki no kyojin');
  expect(normalizar('Pokémon')).toBe('pokemon');
  expect(normalizar('Tōkyō Ghoul')).toBe('tokyo ghoul'); expect(normalizar('Toukyou Ghoul')).toBe('tokyo ghoul');
  expect(normalizar('The Promised Neverland')).toBe('promised neverland');
  expect(normalizar('Fate/Zero')).toBe('fate zero');
  expect(normalizar('Kaguya & Shirogane')).toBe('kaguya and shirogane');
});
test('variantes', () => {
  expect(variantes('Shingeki no Kyojin Season 2')).toContain('Shingeki no Kyojin');
  expect(variantes('unravel (TV Size)')).toContain('unravel');
  expect(variantes('Mob Psycho 100 II')).toContain('Mob Psycho 100');
});
test('tolerancia', () => { expect([3, 4, 7, 8, 14, 15].map(tolerancia)).toEqual([0, 1, 1, 2, 2, 3]); });
test('distancia', () => { expect(distancia('gurenje', 'gurenge')).toBe(1); expect(distancia('', 'abc')).toBe(3); expect(distancia('ado', 'ado')).toBe(0); });
test('acierta con faltas, espacios, temporada, paréntesis y nombre alternativo', () => {
  expect(acierta('kimetsu no yaba', ['Kimetsu no Yaiba'])).toBe(true);
  expect(acierta('kimetsunoyaiba', ['Kimetsu no Yaiba'])).toBe(true);
  expect(acierta('Attack on Titan', ['Shingeki no Kyojin', 'Attack on Titan'])).toBe(true);
  expect(acierta('Shingeki no Kyojin', ['Shingeki no Kyojin Season 2'])).toBe(true);
  expect(acierta('unravel', ['unravel (TV Size)'])).toBe(true);
  expect(acierta('lisa', ['LiSA'])).toBe(true); expect(acierta('K-On', ['K-On!'])).toBe(true);
});
test('no acierta lo que no es (Review Focus 5)', () => {
  expect(acierta('Adp', ['Ado'])).toBe(false); expect(acierta('Aimer', ['LiSA'])).toBe(false);
  expect(acierta('Naruto', ['Naruto Shippuuden'])).toBe(false);
  expect(acierta('', ['x'])).toBe(false); expect(acierta('  !! ', [''])).toBe(false); expect(acierta('x', [])).toBe(false);
});
test('sugerir', () => {
  const l = ['Kimetsu no Yaiba', 'Jujutsu Kaisen', 'Akame ga Kill', 'Kaiji'];
  expect(sugerir('kime', l)).toEqual(['Kimetsu no Yaiba']);
  expect(sugerir('kai', l)).toEqual(['Jujutsu Kaisen', 'Kaiji']);
  expect(sugerir('ka', l)).toEqual(['Jujutsu Kaisen', 'Kaiji', 'Akame ga Kill']);
  expect(sugerir('ka', l, 1)).toEqual(['Jujutsu Kaisen']);
  expect(sugerir('k', l)).toEqual([]);
  expect(sugerir('ka', [...l, 'Kaiji'])).toEqual(['Jujutsu Kaisen', 'Kaiji', 'Akame ga Kill']);
});
