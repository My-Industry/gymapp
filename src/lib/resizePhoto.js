// Website only: cuts the middle square out of a picked picture and shrinks it until it fits in a sheet cell.
import { PHOTO_STEPS, cleanPhoto } from './photo.js';

export async function resizePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); // unlike createImageBitmap, an <img> turns phone pictures the right way up everywhere
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    for (const [size, quality] of PHOTO_STEPS) {
      canvas.width = canvas.height = Math.min(size, side);
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff'; // a see-through PNG would otherwise turn black
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(
        image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height,
      );
      const data = cleanPhoto(canvas.toDataURL('image/jpeg', quality));
      if (data) return data;
    }
    throw new Error('too big');
  } catch {
    throw new Error("That picture couldn't be used. Try another one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
