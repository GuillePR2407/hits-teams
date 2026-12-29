import { describe, expect, test } from 'vitest';
import {
  datosRespuesta, debeEnviarSolo, estadoParte, htmlFormularioEscrita, htmlOpeningMovil, htmlSugerencias, motivoNoCorregir, parteDeOtro,
  queHagoOpening,
} from '../src/online/movil/opening-estado.js';
import { descartaToque } from '../src/online/movil/opening.js';

const p = ({ fase, ventana = null, bloqueados = [], turno = null, solucionVisible = false, actual = { id: 1, audio: 'a' } }) => ({
  juego: 'opening', modo: 'hablada', numero: 1, total: 5, fase, actual,
  jugadores: [{ uid: 'u1', nombre: 'Ana', puntos: 0 }, { uid: 'u2', nombre: 'Leo', puntos: 0 }],
  ranking: [{ uid: 'u1', nombre: 'Ana', puntos: 0, puesto: 1 }, { uid: 'u2', nombre: 'Leo', puntos: 0, puesto: 1 }],
  ronda: { pendientes: ['cancion', 'artista', 'anime'], bloqueados, ventana, turno, respuestas: [], solucionVisible },
});
test('queHagoOpening', () => {
  expect(queHagoOpening(null, 'u1').vista).toBe('cargando');
  expect(queHagoOpening(p({ fase: 'sonando' }), 'u9').vista).toBe('fuera');
  expect(queHagoOpening(p({ fase: 'sonando' }), 'u1')).toEqual({ vista: 'pulsar', yo: { uid: 'u1', nombre: 'Ana', puntos: 0, puesto: 1 }, quien: null });
  expect(queHagoOpening(p({ fase: 'pulsado', ventana: { hasta: 1, pulsaciones: [{ uid: 'u1', hora: 1 }] } }), 'u1').vista).toBe('pulsado-ya');
  expect(queHagoOpening(p({ fase: 'pulsado', ventana: { hasta: 1, pulsaciones: [{ uid: 'u2', hora: 1 }] } }), 'u1').vista).toBe('pulsar');
  expect(queHagoOpening(p({ fase: 'sonando', bloqueados: ['u1'] }), 'u1').vista).toBe('bloqueado');
  expect(queHagoOpening(p({ fase: 'respondiendo', turno: { uid: 'u1', limite: null } }), 'u1').vista).toBe('mi-turno');
  expect(queHagoOpening(p({ fase: 'respondiendo', turno: { uid: 'u2', limite: null } }), 'u1')).toMatchObject({ vista: 'turno-de-otro', quien: 'Leo' });
  expect(queHagoOpening(p({ fase: 'revelada' }), 'u1').vista).toBe('revelada');
  expect(queHagoOpening(p({ fase: 'final' }), 'u9').vista).toBe('final');
});
test('el móvil no enseña la solución antes de revelada, aunque esté en los datos', () => {
  const visto = p({ fase: 'respondiendo', turno: { uid: 'u2', limite: null }, solucionVisible: true, actual: { id: 1, anime: 'Kimetsu no Yaiba', cancion: 'Gurenge', artistas: ['LiSA'], secuencia: 1, anio: 2019, audio: 'a' } });
  const html = htmlOpeningMovil(visto, queHagoOpening(visto, 'u1'));
  expect(html).not.toContain('Gurenge'); expect(html).not.toContain('Kimetsu'); expect(html).toContain('Leo está respondiendo');
  const revelada = { ...visto, fase: 'revelada' };
  expect(htmlOpeningMovil(revelada, queHagoOpening(revelada, 'u1'))).toContain('Gurenge');
});
test('el pulsador lleva la carta y se desactiva enviando', () => {
  const s = p({ fase: 'sonando' });
  expect(htmlOpeningMovil(s, queHagoOpening(s, 'u1'))).toMatch(/data-a="pulsar"(?![^>]*disabled)/);
  expect(htmlOpeningMovil(s, queHagoOpening(s, 'u1'), { enviando: true })).toMatch(/data-a="pulsar"[^>]*disabled/);
});
test('toque recién pintado: el mando nunca; el pulsador solo si antes no se veía el pulsador', () => {
  // Recién pintado (a los 100 ms) y ya mirado (a los 1000 ms).
  for (const a of ['m-ver', 'm-puntuar', 'm-saltar', 'm-siguiente-op', 'm-revelar', 'm-corregir']) {
    expect(descartaToque(a, 'revelada', 0, 100)).toBe(true);
    expect(descartaToque(a, 'revelada', 0, 1000)).toBe(false);
  }
  // "Siguiente" en el mando y el segundo toque cae en el pulsador de la canción nueva (o tras un rebote).
  expect(descartaToque('pulsar', 'revelada', 0, 100)).toBe(true);
  expect(descartaToque('pulsar', 'turno-de-otro', 0, 100)).toBe(true);
  expect(descartaToque('pulsar', 'revelada', 0, 1000)).toBe(false);
  // Ha pulsado otro y se sigue viendo el pulsador: es una carrera, no se descarta.
  expect(descartaToque('pulsar', 'pulsar', 0, 100)).toBe(false);
  // Ni expulsar ni las marcas, que no cambian la partida.
  expect(descartaToque('m-expulsar', 'revelada', 0, 100)).toBe(false);
  expect(descartaToque('m-marca', 'revelada', 0, 100)).toBe(false);
  expect(descartaToque('sugerencia', 'mi-turno', 0, 100)).toBe(false);
});
test('parteDeOtro', () => {
  const ronda = { respuestas: [{ marcas: { cancion: true, artista: false, anime: null } }, { marcas: { cancion: null, artista: false, anime: true } }] };
  expect(parteDeOtro(ronda, 1, 'cancion')).toBe(true); expect(parteDeOtro(ronda, 0, 'cancion')).toBe(false);
  expect(parteDeOtro(ronda, 0, 'anime')).toBe(true); expect(parteDeOtro(ronda, 0, 'artista')).toBe(false);
});
test('datosRespuesta', () => {
  const p = { actual: { id: 7 }, ronda: { pendientes: ['cancion', 'anime'] } };
  expect(datosRespuesta(p, { cancion: ' Gurenge ', artista: 'LiSA', anime: 'x'.repeat(100) }))
    .toEqual({ carta: 7, cancion: ' Gurenge ', artista: '', anime: 'x'.repeat(80) });
});
test('datosRespuesta: nunca undefined, aunque falte un campo', () => {
  const p = { actual: { id: 7 }, ronda: { pendientes: ['cancion', 'artista', 'anime'] } };
  expect(datosRespuesta(p, { cancion: 'Gurenge' })).toEqual({ carta: 7, cancion: 'Gurenge', artista: '', anime: '' });
});

describe('formulario de la respuesta escrita', () => {
  // Ana ya acertó la canción; el opening no tiene intérprete (P4): el artista nunca estuvo en pendientes.
  const ronda = {
    pendientes: ['anime'], bloqueados: ['u1'], turno: { uid: 'u2', limite: 1 },
    respuestas: [{ uid: 'u1', texto: { cancion: 'Gurenge', artista: '', anime: '' }, marcas: { cancion: true, artista: null, anime: false }, puntos: 2 }],
  };
  test('estadoParte: libre, ya acertada u oculta (no se jugaba)', () => {
    expect(estadoParte(ronda, 'anime')).toBe('libre');
    expect(estadoParte(ronda, 'cancion')).toBe('acertada');
    expect(estadoParte(ronda, 'artista')).toBe('oculta');
  });
  test('tres campos de 80 con su nombre; lo acertado, desactivado; lo que no se jugaba, oculto', () => {
    const html = htmlFormularioEscrita({ ronda });
    expect([...html.matchAll(/<md-outlined-text-field[^>]*maxlength="80"/g)]).toHaveLength(3);
    for (const nombre of ['Canción', 'Artista', 'Anime']) expect(html).toContain(`label="${nombre}"`);
    expect(html).toMatch(/name="cancion"[^>]*disabled[^>]*supporting-text="✓ ya acertada"/);
    expect(html).toMatch(/data-parte="artista" hidden/);
    expect(html).not.toMatch(/name="anime"[^>]*disabled/);
    expect(html).toContain('type="submit"'); expect(html).toContain('Enviar');
  });
  test('sugerencias: botones que rellenan el campo, escapados', () => {
    const html = htmlSugerencias('anime', ['Kimetsu no Yaiba', '<b>Ojo</b>']);
    expect(html).toContain('data-a="sugerencia" data-parte="anime" data-v="Kimetsu no Yaiba"');
    expect(html).toContain('&lt;b&gt;Ojo&lt;/b&gt;'); expect(html).not.toContain('<b>Ojo</b>');
    expect(htmlSugerencias('anime', [])).toBe('');
  });
  test('mi turno en escrita: la cuenta, de 20 s si no se dice otra', () => {
    const p = {
      modo: 'escrita', fase: 'respondiendo', numero: 1, total: 5, actual: { id: 1 },
      jugadores: [{ uid: 'u2', nombre: 'Leo', puntos: 0 }], ranking: [{ uid: 'u2', nombre: 'Leo', puntos: 0, puesto: 1 }], ronda,
    };
    const q = queHagoOpening(p, 'u2');
    expect(q.vista).toBe('mi-turno');
    expect(htmlOpeningMovil(p, q)).toContain('20 s');
    expect(htmlOpeningMovil(p, q, { cuenta: 4200 })).toContain('5 s');
  });
});

describe('qué se puede corregir', () => {
  const g = {
    jugadores: [{ uid: 'u1', nombre: 'Ana', puntos: 2 }, { uid: 'u2', nombre: 'Leo', puntos: 0 }],
    ronda: {
      respuestas: [
        { uid: 'u1', marcas: { cancion: true, artista: false, anime: false }, puntos: 2 },
        { uid: 'u2', marcas: { cancion: false, artista: false, anime: null }, puntos: 0 },
        { uid: 'u9', marcas: { cancion: false, artista: false, anime: false }, puntos: 0 },
      ],
    },
  };
  test('una marca a ✗ cuya parte ya tiene otro, no; null, no; quien ya no juega, no', () => {
    expect(motivoNoCorregir(g, 0, 'cancion')).toBe(null);
    expect(motivoNoCorregir(g, 0, 'anime')).toBe(null);
    expect(motivoNoCorregir(g, 1, 'cancion')).toBe('Esa parte ya la acertó otro jugador');
    expect(motivoNoCorregir(g, 1, 'artista')).toBe(null);
    expect(motivoNoCorregir(g, 1, 'anime')).toBe('No se jugaba');
    expect(motivoNoCorregir(g, 2, 'anime')).toBe('Ya no está en la partida');
  });
  test('quitar un ✓ que dejaría al jugador en negativo, no (P9)', () => {
    const vuelto = { ...g, jugadores: [{ uid: 'u1', nombre: 'Ana', puntos: 0 }, g.jugadores[1]] };
    expect(motivoNoCorregir(vuelto, 0, 'cancion')).toBe('Se quedaría con puntos negativos');
  });
});
test('mando: el segundo toque en una marca recién corregida no vale, aunque claveVista no haya cambiado', () => {
  // claveVista cambió a los 0 ms; las marcas de las respuestas, a los 1000 ms.
  expect(descartaToque('m-corregir', 'revelada', 0, 1150, 1000)).toBe(true);
  expect(descartaToque('m-corregir', 'revelada', 0, 1700, 1000)).toBe(false);
  // Las demás del mando siguen contando solo desde claveVista.
  expect(descartaToque('m-siguiente-op', 'revelada', 0, 1150, 1000)).toBe(false);
  expect(descartaToque('pulsar', 'pulsar', 0, 1150, 1000)).toBe(false);
});
test('el pulsador de otra canción recién pintado no vale, aunque el móvil no viera revelada (pulsar → pulsar)', () => {
  expect(descartaToque('pulsar', 'pulsar', 0, 100, 0, true)).toBe(true);
  expect(descartaToque('pulsar', 'pulsar', 0, 1000, 0, true)).toBe(false);
  // En la misma canción sigue siendo una carrera.
  expect(descartaToque('pulsar', 'pulsar', 0, 100, 0, false)).toBe(false);
});
test('los pulsadores llevan un título oculto adonde vuelve el foco', () => {
  for (const [visto, uid] of [[p({ fase: 'sonando' }), 'u1'], [p({ fase: 'sonando', bloqueados: ['u1'] }), 'u1'],
    [p({ fase: 'pulsado', ventana: { hasta: 1, pulsaciones: [{ uid: 'u1', hora: 1 }] } }), 'u1']]) {
    expect(htmlOpeningMovil(visto, queHagoOpening(visto, uid))).toContain('<h1 class="visualmente-oculto" tabindex="-1">Pulsador</h1>');
  }
});
test('debeEnviarSolo: a 0,5 s del límite, con algo escrito y una sola vez', () => {
  const campos = { cancion: '', artista: ' ', anime: 'Naruto' };
  expect(debeEnviarSolo({ restante: 600, campos, enviada: false })).toBe(false);
  expect(debeEnviarSolo({ restante: 500, campos, enviada: false })).toBe(true);
  expect(debeEnviarSolo({ restante: -200, campos, enviada: false })).toBe(true);
  expect(debeEnviarSolo({ restante: 400, campos, enviada: true })).toBe(false);
  expect(debeEnviarSolo({ restante: 400, campos: { cancion: '', artista: '  ', anime: '' }, enviada: false })).toBe(false);
});
