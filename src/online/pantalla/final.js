// La pantalla final de la sala, igual en los dos juegos: jugar la revancha o volver a la sala de espera.

// ocupado: 'revancha' | 'espera' mientras el anfitrión lo hace (los dos botones se desactivan).
export function htmlBotonesFinal(ocupado, { cargando = 'Cargando canciones…' } = {}) {
  const desactivado = ocupado ? 'disabled' : '';
  return `<div class="acciones">
      <md-filled-button data-a="revancha" ${desactivado}>${ocupado === 'revancha' ? cargando : 'Jugar la revancha'}</md-filled-button>
      <md-outlined-button data-a="espera" ${desactivado}>Volver a la sala de espera</md-outlined-button>
    </div>`;
}

// Devuelve despues(que, hacer, fallo): marca ocupado (alOcupado(que), y alOcupado(null) al acabar), espera a
// hacer() y, si no sale, avisa con fallo[motivo] ?? fallo.otro, o con fallo.error si lanza. 'parada' y
// 'otra-pestana' no se avisan: la pantalla ya no lleva la sala.
export function crearDespues({ alOcupado, avisar }) {
  return async (que, hacer, fallo) => {
    alOcupado(que);
    try {
      const { ok, motivo } = await hacer();
      if (!ok && motivo !== 'parada' && motivo !== 'otra-pestana') avisar(fallo[motivo] ?? fallo.otro);
    } catch (error) {
      console.error(`No se ha podido: ${que}`, error);
      avisar(fallo.error);
    } finally {
      alOcupado(null);
    }
  };
}
