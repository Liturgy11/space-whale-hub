import type { GalleryNamePreference } from '@/lib/gallery-pieces'

/**
 * Credit line for a gallery piece. Computed on the server so that an anonymous
 * artist's name is never sent to the browser.
 */
export function galleryAttribution(
  artistName: string | null | undefined,
  preference: GalleryNamePreference
): string | null {
  if (preference === 'anonymous') return 'Shared anonymously'

  const name = artistName?.trim()
  if (!name) return null

  if (preference === 'initials') {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => `${word[0].toUpperCase()}.`)
      .join(' ')
  }

  return name
}
