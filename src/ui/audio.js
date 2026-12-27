// Intenta reproducir; devuelve si ha sonado.
// NotAllowedError: el navegador exige un toque antes de sonar → alBloqueo.
// AbortError: se cambió de canción a mitad de carga → se ignora.
export async function intentarReproducir(audio, alBloqueo, alError) {
  try {
    await audio.play();
    return true;
  } catch (e) {
    if (e?.name === 'NotAllowedError') alBloqueo();
    else if (e?.name !== 'AbortError') alError();
    return false;
  }
}
