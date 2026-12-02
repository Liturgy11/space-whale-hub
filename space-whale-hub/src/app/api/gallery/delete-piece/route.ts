import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminUser } from '@/lib/auth-server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

export const dynamic = 'force-dynamic'

/**
 * Removes a piece from the gallery and deletes its image. Used when an artist
 * withdraws consent, so removal is complete rather than just hidden.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdminUser(request)
    if (!auth.ok) return auth.response

    const body = await request.json().catch(() => ({}))
    const id = typeof body.id === 'string' ? body.id : ''
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing piece id' }, { status: 400 })
    }

    const supabaseAdmin = getSupabaseAdmin()

    const { data: row, error: readError } = await supabaseAdmin
      .from('gallery_pieces')
      .select('storage_path')
      .eq('id', id)
      .maybeSingle()
    if (readError) throw readError
    if (!row) {
      return NextResponse.json({ success: false, error: 'Piece not found' }, { status: 404 })
    }

    const { error: storageError } = await supabaseAdmin.storage
      .from('gallery')
      .remove([row.storage_path])
    if (storageError) throw storageError

    const { error: deleteError } = await supabaseAdmin
      .from('gallery_pieces')
      .delete()
      .eq('id', id)
    if (deleteError) throw deleteError

    return NextResponse.json({ success: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Could not remove piece'
    console.error('gallery delete-piece error:', e)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
