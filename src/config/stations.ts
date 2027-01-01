export interface Station {
  id: number;
  /** Display dial frequency in MHz (purely aesthetic tuner position) */
  frequency: number;
  /** Station artist or curator label */
  artist: string;
  /** Short monogram shown in the artist image placeholder until a photo is added */
  initials: string;
  /** Optional path or URL to an artist photo (e.g. '/artists/kishore.jpg') */
  image?: string;
  /** Public YouTube playlist ID (starts with PL..., OLAK5uy_..., etc.) */
  playlistId: string;
}

/**
 * Single editable station list for RadioWala.
 *
 * Tips:
 * - Use a PUBLIC YouTube playlist (or YouTube Music playlist) whose ID starts with `PL`.
 * - Avoid auto-generated `RD...` mixes, which do not work reliably inside embeds.
 * - Drop artist images into `public/artists/` and set `image: '/artists/name.jpg'`.
 */
export const STATIONS: Station[] = [
  {
    id: 1,
    frequency: 88.6,
    artist: 'Kishore Kumar',
    initials: 'KK',
    playlistId: 'PLBKzzWUn97oZRdvK-BZ3pCP1PU7ApfQX-',
  },
  {
    id: 2,
    frequency: 91.4,
    artist: 'Jagjit Singh',
    initials: 'JS',
    playlistId: 'PLJeNQvgQ4Sl_beDke_V6L2OL67jl3CfF4',
  },
  {
    id: 3,
    frequency: 94.8,
    artist: 'A. R. Rahman',
    initials: 'AR',
    playlistId: 'PLALHET4IeeEjt3j27-PV4zRqpAiZMHzED',
  },
  {
    id: 4,
    frequency: 98.2,
    artist: 'R. D. Burman',
    initials: 'RD',
    playlistId: 'PL4OqLl4qvLkfK4r-OQ5Z1G98LAXALAri5',
  },
];

export const DIAL_RANGE = {
  min: 86,
  max: 102,
} as const;
