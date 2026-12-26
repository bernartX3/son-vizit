/** Görsel dosyasını ham piksele açar; işçide ya da ana iş parçacığında çalışır. */
export async function readPicture({ url, flip }) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Doku yüklenemedi: ${url} (${response.status})`);
  // Normal ve pürüzlülük sayıdır: tarayıcının renk yönetimi onlara dokunmasın.
  const bitmap = await createImageBitmap(await response.blob(), {
    imageOrientation: flip ? 'flipY' : 'from-image', colorSpaceConversion: 'none', premultiplyAlpha: 'none',
  });
  const { width, height } = bitmap;
  if (width !== height || (width & (width - 1)) !== 0) throw new Error(`Doku kare ve ikinin kuvveti olmalı: ${url}`);
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { pixels: new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer), size: width };
}
