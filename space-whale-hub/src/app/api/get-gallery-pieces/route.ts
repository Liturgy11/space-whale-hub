import { NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { galleryAttribution } from '@/lib/gallery-attribution'

export const dynamic = 'force-dynamic'

type Row = {
  id: string
  image_url: string
  width: number
  height: number
  title: string | null
  description: string | null
  medium: string | null
  artist_name: string | null
  name_preference: 'named' | 'initials' | 'anonymous'
  content_note: string | null
}

export async function GET() {
  try {
    const supabaseAdmin = getSupabaseAdmin()
    const { data, error } = await supabaseAdmin
      .from('gallery_pieces')
      .select(
        'id, image_url, width, height, title, description, medium, artist_name, name_preference, content_note'
      )
      .eq('is_published', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })

    if (error) throw error

    const pieces = ((data as Row[] | null) ?? []).map((row) => ({
      id: row.id,
      src: row.image_url,
      width: row.width,
      height: row.height,
      title: row.title,
      description: row.description,
      medium: row.medium,
      attribution: galleryAttribution(row.artist_name, row.name_preference),
      contentNote: row.content_note,
    }))

    return NextResponse.json(
      { success: true, data: pieces },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } }
    )
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Failed to load gallery'
    console.error('get-gallery-pieces error:', e)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
