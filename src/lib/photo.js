// Member photographs: small square JPGs kept as base64 text in the gym sheet's "Photos" tab.
// Used by the website, the mobile app and the server.

/** One Google Sheets cell holds at most 50,000 characters; stay a little under it. */
export const MAX_PHOTO_CHARS = 49000;

/** Sizes (pixels, square) and JPG qualities to try, best first, until the picture fits in a cell. */
export const PHOTO_STEPS = [[400, 0.8], [400, 0.65], [320, 0.7], [320, 0.55], [256, 0.6], [200, 0.5]];

/** What an <img> or <Image> shows. '' when there is no photograph. */
export const photoUri = (base64) => (base64 ? `data:image/jpeg;base64,${base64}` : '');

/** The bare base64 of a JPG that fits in a cell (a "data:" prefix is dropped), or '' when it isn't one. */
export function cleanPhoto(input) {
  const data = String(input ?? '').replace(/^data:image\/jpeg;base64,/, '');
  const ok = data.length <= MAX_PHOTO_CHARS && data.startsWith('/9j/') // every JPG starts with these bytes
    && /^[A-Za-z0-9+/]+={0,2}$/.test(data);
  return ok ? data : '';
}
