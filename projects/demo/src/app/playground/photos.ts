/** Sample photos (picsum.photos, Unsplash license). */
export interface Photo {
  id: number;
  title: string;
  /** Width / height of the photo, for the multi-aspect layout. */
  ratio: string;
}

export const PHOTOS: Photo[] = [
  { id: 1015, title: 'River', ratio: '16/9' },
  { id: 1016, title: 'Canyon', ratio: '3/4' },
  { id: 1018, title: 'Mountains', ratio: '1/1' },
  { id: 1019, title: 'Coast', ratio: '9/16' },
  { id: 1022, title: 'Aurora', ratio: '16/9' },
  { id: 1036, title: 'Winter', ratio: '3/4' },
  { id: 1039, title: 'Falls', ratio: '1/1' },
  { id: 1043, title: 'Forest', ratio: '16/9' },
  { id: 1044, title: 'Lake', ratio: '9/16' },
  { id: 1050, title: 'Shore', ratio: '3/4' },
];

export function photoUrl(photo: Photo, width = 800, height = 600): string {
  return `https://picsum.photos/id/${photo.id}/${width}/${height}`;
}
