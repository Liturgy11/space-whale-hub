import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminUser } from '@/lib/auth-server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

export const dynamic = 'force-dynamic'

const ID_PATTERN = /^[0-9a-f-]{36}$/i

/**
 * Admin-only: returns a piece's editable fields, including the artist name and
 * name setting that the public gallery API deliberately withholds.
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

    const { data, error } = await getSupabaseAdmin()
      .from('gallery_pieces')
      .select('id, image_url, title, medium, description, artist_name, name_preference, content_note')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    if (!data) {
      return NextResponse.json({ success: false, error: 'Piece not found' }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      data: {
        id: data.id,
        src: data.image_url,
        title: data.title,
        medium: data.medium,
        description: data.description,
        artistName: data.artist_name,
        namePreference: data.name_preference,
        contentNote: data.content_note,
      },
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Could not load piece'
    console.error('gallery get-piece error:', e)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
