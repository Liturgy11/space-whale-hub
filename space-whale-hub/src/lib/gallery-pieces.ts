/**
 * Shared types and constants for Constellation → Gallery.
 * Pieces are stored in the `gallery_pieces` table; see supabase-gallery-pieces.sql.
 */

export type GalleryNamePreference = 'named' | 'initials' | 'anonymous'

/** A piece as returned to the browser by /api/get-gallery-pieces. */
export interface GalleryPiece {
  id: string
  src: string
  /** Natural pixel size, used to reserve space before the image loads. */
  width: number
  height: number
  title?: string | null
  description?: string | null
  medium?: string | null
  /**
   * Server-computed credit line (name, initials, or "Shared anonymously").
   * The artist's full name is only sent when they chose to be named.
   */
  attribution?: string | null
  /** If set, the image is blurred until the viewer chooses to see it. */
  contentNote?: string | null
}

/** What the admin edit form needs, including fields the public API withholds. */
export interface EditableGalleryPiece {
  id: string
  src: string
  title: string | null
  medium: string | null
  description: string | null
  artistName: string | null
  namePreference: GalleryNamePreference
  contentNote: string | null
}

/** Browser-side admin check. The server enforces this again on every write. */
export const GALLERY_ADMIN_EMAIL = 'lizwamc@gmail.com'

export const GALLERY_ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

export const GALLERY_MAX_UPLOAD_BYTES = 15 * 1024 * 1024
