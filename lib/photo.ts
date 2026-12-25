/** Makes a phone photo small enough to send and turns it into a JPEG the server can read. */
export async function toJpeg(url: string): Promise<Blob> {
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => { throw new Error('We couldn’t open that photo. Try taking it again.'); });
  const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('We couldn’t open that photo. Try taking it again.'))), 'image/jpeg', 0.88));
}
