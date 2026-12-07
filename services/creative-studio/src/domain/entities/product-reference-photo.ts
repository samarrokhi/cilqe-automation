export const MAX_REFERENCE_PHOTO_BYTES = 25 * 1024 * 1024;
export const MIN_REFERENCE_PHOTO_DIMENSION_PX = 200;

const ALLOWED_REFERENCE_VIEWS = new Set([
  'front',
  'back',
  'sleeve_left',
  'sleeve_right',
  'neck_outer',
  'neck_inner',
  'angle',
  'detail',
]);

export function normalizeReferencePhotoView(raw?: string): string {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (ALLOWED_REFERENCE_VIEWS.has(normalized)) {
    return normalized;
  }
  return normalized || 'front';
}
