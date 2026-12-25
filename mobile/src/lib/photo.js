// Cuts the middle square out of a picture from the camera or gallery and shrinks it until it fits in a sheet cell.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { PHOTO_STEPS, cleanPhoto } from '@lib/photo.js';

/** `asset` comes from expo-image-picker. Returns base64 JPG. */
export async function shrinkPhoto({ uri, width, height }) {
  const side = Math.min(width, height);
  // iOS crops to a square in the picker, but not every Android gallery does.
  const crop = { originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side };
  for (const [size, compress] of PHOTO_STEPS) {
    const target = Math.min(size, side);
    const image = await ImageManipulator.manipulate(uri).crop(crop).resize({ width: target, height: target }).renderAsync();
    const { base64 } = await image.saveAsync({ base64: true, compress, format: SaveFormat.JPEG });
    const data = cleanPhoto(base64);
    if (data) return data;
  }
  throw new Error("That picture couldn't be used. Try another one.");
}
