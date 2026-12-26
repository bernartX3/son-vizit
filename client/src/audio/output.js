// Sesin hangi kulaklıktan ya da hoparlörden çıkacağı.

export const canChooseOutput = 'setSinkId' in (globalThis.AudioContext?.prototype ?? {});

/** @param {string} id aygıt kimliği; boş: işletim sisteminin seçtiği */
export async function routeOutput(ctx, id) {
  if (!canChooseOutput || !ctx || ctx.state === 'closed' || ctx.sinkId === id) return;
  try {
    await ctx.setSinkId(id);
  } catch {
    // Aygıt çıkarılmış ya da izin geri alınmış: ses kaybolmasın, varsayılana dönsün.
    if (ctx.sinkId !== '') await ctx.setSinkId('').catch(() => {});
  }
}
