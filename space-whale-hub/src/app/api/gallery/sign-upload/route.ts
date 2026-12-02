import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminUser } from '@/lib/auth-server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { GALLERY_ALLOWED_TYPES, GALLERY_MAX_UPLOAD_BYTES } from '@/lib/gallery-pieces'

export const dynamic = 'force-dynamic'

/**
 * Step 1 of adding a gallery piece: returns a signed upload URL so the browser
 * can send the image straight to storage (avoids the serverless body limit).
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdminUser(request)
    if (!auth.ok) return auth.response

    const body = await request.json().catch(() => ({}))
    const contentType = String(body.contentType || '')
    const fileSize = Number(body.fileSize || 0)

    const ext = GALLERY_ALLOWED_TYPES[contentType]
    if (!ext) {
      return NextResponse.json(
        { success: false, error: 'Please use a JPG, PNG, WebP or GIF image.' },
        { status: 400 }
      )
    }
    if (fileSize > GALLERY_MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, error: 'That image is too large. Please use one under 15 MB.' },
        { status: 400 }
      )
    }

    const path = `pieces/${crypto.randomUUID()}.${ext}`
    const supabaseAdmin = getSupabaseAdmin()
    const bucket = supabaseAdmin.storage.from('gallery')

    const { data, error } = await bucket.createSignedUploadUrl(path)
    if (error || !data) {
      console.error('gallery sign-upload failed:', error)
      return NextResponse.json(
        { success: false, error: error?.message || 'Could not start upload' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      data: {
        path: data.path || path,
        token: data.token,
        contentType,
      },
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    console.error('gallery sign-upload error:', e)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
