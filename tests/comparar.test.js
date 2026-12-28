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
test('variantes: sin feat. ni ft.', () => {
  expect(variantes('database feat. TAKUMA (10 Feet)')).toContain('database');
  expect(variantes('Departure ft. Ono')).toContain('Departure');
  expect(acierta('database', ['database feat. TAKUMA (10 Feet)'])).toBe(true);
});
test('variantes: sin lo que va entre virgulillas', () => {
  expect(variantes('Target ~Akai Shougeki~')).toContain('Target');
  expect(variantes('Target 〜Akai Shougeki〜')).toContain('Target');
});
test('variantes: sin el subtítulo final entre guiones', () => {
  expect(variantes('Rinbu - revolution')).toContain('Rinbu');
  expect(variantes('DARKER THAN BLACK -Black Contractor-')).toContain('DARKER THAN BLACK');
  expect(variantes('K-On!')).toEqual(['K-On!']);
});
test('variantes: el título principal antes de ":"', () => {
  expect(variantes('Code Geass: Hangyaku no Lelouch')).toContain('Code Geass');
  expect(variantes('Re:Zero')).toEqual(['Re:Zero']);
});
test('variantes: "part" solo como palabra entera', () => {
  expect(variantes('Counterpart 2')).not.toContain('Counter');
  expect(variantes('Lupin Part 5')).toContain('Lupin');
});
test('"ou" y "oo" seguidas de "l" no se acortan', () => {
  expect(normalizar('Ghoul Soul School')).toBe('ghoul soul school');
  expect(normalizar('Shoujo')).toBe('shojo');
});
test('acierta junto y con una falta', () => {
  expect(acierta('onepunchmen', ['One Punch Man'])).toBe(true);
  expect(acierta('onepanchmen xx', ['One Punch Man'])).toBe(false);
});
test('el orden de las palabras da igual solo con sinOrden (artistas)', () => {
  expect(acierta('Takahashi Yoko', ['Yoko Takahashi'], { sinOrden: true })).toBe(true);
  expect(acierta('Takahasi Youko', ['Yoko Takahashi'], { sinOrden: true })).toBe(true);
  expect(acierta('Takahashi Yoko', ['Yoko Takahashi'])).toBe(false);
  expect(acierta('Aimer', ['LiSA'], { sinOrden: true })).toBe(false);
});
test('las cifras tienen que coincidir', () => {
  expect(acierta('Persona 4', ['Persona 5'])).toBe(false);
  expect(acierta('Steins Gate 0', ['Steins Gate 8'])).toBe(false);
  expect(acierta('City Hunter', ['City Hunter 3'])).toBe(true);
  expect(acierta('Mob Psycho 100', ['Mob Psycho 100 II'])).toBe(true);
  expect(acierta('mobpsycho100', ['Mob Psycho 100'])).toBe(true);
  expect(acierta('227', ['22/7'])).toBe(true);
});
