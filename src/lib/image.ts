/** Downscales an image to a compact JPEG data URL so it can live in the Realtime Database. */
export async function compressImage(file: File, max = 1000): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not-image");
  const bitmap = await createImageBitmap(file);
  let size = max;
  for (const quality of [0.8, 0.65, 0.5, 0.4]) {
    const k = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bitmap.width * k);
    c.height = Math.round(bitmap.height * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#07172d";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bitmap, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", quality);
    if (url.length < 380000) return url;
    size = Math.round(size * 0.75);
  }
  throw new Error("too-large");
}
