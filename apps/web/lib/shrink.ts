/** The longest side a picture is kept at: sharp on any phone, a fraction of what a camera makes. */
const SIDE = 1600;
/** What can be opened at all; a camera's own file is well under it. */
export const MAX_PICTURE = 30 * 1024 * 1024;

/** The size a picture is drawn at to fit within a side, never larger than it is. */
export function fitWithin(width: number, height: number, side = SIDE): [number, number] {
  const z = Math.min(1, side / Math.max(width, height));
  return [Math.max(1, Math.round(width * z)), Math.max(1, Math.round(height * z))];
}

/**
 * A photo made light enough to keep and to open on a slow network. What moves
 * (a GIF), what is small already, or cannot be opened here stays as it is.
 */
export async function shrinkPicture(file: File): Promise<File> {
  if (file.type === 'image/gif' || (file.size < 350_000 && file.type !== 'image/heic')) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const [width, height] = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    // A logo's empty background needs PNG; a photo does not.
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
    return blob && blob.size < file.size ? new File([blob], type === 'image/png' ? 'photo.png' : 'photo.jpg', { type }) : file;
  } catch {
    return file;
  }
}
