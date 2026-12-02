import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminUser } from '@/lib/auth-server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import type { GalleryNamePreference } from '@/lib/gallery-pieces'

export const dynamic = 'force-dynamic'

const PATH_PATTERN = /^pieces\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/
const PREFERENCES: GalleryNamePreference[] = ['named', 'initials', 'anonymous']

function clean(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

/**
 * Step 2 of adding a gallery piece: after the image is uploaded, save its
 * details. Refuses to save unless the artist's consent has been confirmed.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdminUser(request)
    if (!auth.ok) return auth.response

    const body = await request.json().catch(() => ({}))

    const path = typeof body.path === 'string' ? body.path : ''
    if (!PATH_PATTERN.test(path)) {
      return NextResponse.json({ success: false, error: 'Invalid image path' }, { status: 400 })
    }

    if (body.consentConfirmed !== true) {
      return NextResponse.json(
        { success: false, error: 'Please confirm the artist has agreed to this piece being shown.' },
        { status: 400 }
      )
    }

    const width = Number(body.width)
    const height = Number(body.height)
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
      return NextResponse.json({ success: false, error: 'Image size is missing' }, { status: 400 })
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

    const supabaseAdmin = getSupabaseAdmin()
    const imageUrl = supabaseAdmin.storage.from('gallery').getPublicUrl(path).data.publicUrl

    const { data, error } = await supabaseAdmin
      .from('gallery_pieces')
      .insert({
        storage_path: path,
        image_url: imageUrl,
        width,
        height,
        title: clean(body.title, 200),
        description: clean(body.description, 2000),
        medium: clean(body.medium, 120),
        artist_name: artistName,
        name_preference: namePreference,
        content_note: clean(body.contentNote, 300),
        consent_confirmed: true,
        is_published: true,
      })
      .select('id')
      .single()

    if (error) throw error

    return NextResponse.json({ success: true, data: { id: data.id } })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Could not save piece'
    console.error('gallery create-piece error:', e)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
