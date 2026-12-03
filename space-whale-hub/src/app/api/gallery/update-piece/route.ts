import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminUser } from '@/lib/auth-server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import type { GalleryNamePreference } from '@/lib/gallery-pieces'

export const dynamic = 'force-dynamic'

const ID_PATTERN = /^[0-9a-f-]{36}$/i
const PREFERENCES: GalleryNamePreference[] = ['named', 'initials', 'anonymous']

function clean(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

/**
 * Admin-only: updates a piece's details (title, medium, description, artist
 * name setting, content note). The image itself is not changed here.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdminUser(request)
    if (!auth.ok) return auth.response

    const body = await request.json().catch(() => ({}))
    const id = typeof body.id === 'string' ? body.id : ''
    if (!ID_PATTERN.test(id)) {
      return NextResponse.json({ success: false, error: 'Invalid piece id' }, { status: 400 })
    }

    const namePreference: GalleryNamePreference = PREFERENCES.includes(body.namePreference)
      ? body.namePreference
      : 'named'

    const artistName = clean(body.artistName, 120)
    if (namePreference !== 'anonymous' && !artistName) {
      return NextResponse.json(
        { success: false, error: 'Add the artist name, or choose "Shared anonymously".' },
        { status: 400 }
      )
    }

    const { data, error } = await getSupabaseAdmin()
      .from('gallery_pieces')
      .update({
        title: clean(body.title, 200),
        medium: clean(body.medium, 120),
        description: clean(body.description, 2000),
        artist_name: artistName,
        name_preference: namePreference,
        content_note: clean(body.contentNote, 300),
      })
      .eq('id', id)
      .select('id')
      .maybeSingle()
    if (error) throw error
    if (!data) {
      return NextResponse.json({ success: false, error: 'Piece not found' }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Could not update piece'
    console.error('gallery update-piece error:', e)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
