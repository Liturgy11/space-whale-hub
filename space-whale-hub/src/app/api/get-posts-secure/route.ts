import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { assertMatchingUserId, verifyAuthUserOptional } from '@/lib/auth-server'
import {
  isJournalStorageUrl,
  parseStoragePublicUrl,
} from '@/lib/storage-urls'

export const dynamic = 'force-dynamic'

const POST_COLUMNS =
  'id, content, tags, content_warning_text, media_url, media_urls, media_type, created_at, user_id'

const POST_COLUMNS_WITH_PIN = `${POST_COLUMNS}, pinned_at`

/** Orbit posts shared from Inner Space still store journal URLs; sign them for display. */
async function withSignedJournalMedia(
  posts: any[],
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>
) {
  const journalUrls = new Set<string>()
  for (const post of posts) {
    if (post.media_url && isJournalStorageUrl(post.media_url)) {
      journalUrls.add(post.media_url)
    }
    for (const url of post.media_urls || []) {
      if (url && isJournalStorageUrl(url)) journalUrls.add(url)
    }
    for (const tag of post.tags || []) {
      if (typeof tag === 'string' && isJournalStorageUrl(tag)) journalUrls.add(tag)
    }
  }

  if (journalUrls.size === 0) return posts

  const signedMap: Record<string, string> = {}
  await Promise.all(
    Array.from(journalUrls).map(async (url) => {
      const parsed = parseStoragePublicUrl(url)
      if (!parsed || parsed.bucket !== 'journal') return
      const { data, error } = await supabaseAdmin.storage
        .from('journal')
        .createSignedUrl(parsed.path, 60 * 60 * 24)
      if (!error && data?.signedUrl) signedMap[url] = data.signedUrl
    })
  )

  if (Object.keys(signedMap).length === 0) return posts

  return posts.map((post) => ({
    ...post,
    media_url: signedMap[post.media_url] || post.media_url,
    media_urls: (post.media_urls || []).map(
      (url: string) => signedMap[url] || url
    ),
    tags: (post.tags || []).map((tag: string) => signedMap[tag] || tag),
  }))
}

async function fetchFeedViaRpc(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  userId: string | null,
  limit: number
) {
  const { data, error } = await supabaseAdmin.rpc('get_community_feed', {
    p_user_id: userId,
    p_limit: limit,
  })

  if (error) throw error
  return Array.isArray(data) ? data : []
}

async function fetchFeedLegacy(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  userId: string | null,
  limit: number
) {
  const ordered = await supabaseAdmin
    .from('posts')
    .select(POST_COLUMNS_WITH_PIN)
    .order('pinned_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(limit)

  let posts = ordered.data
  let error = ordered.error

  // Feed still loads before the pin column has been added.
  if (error && /pinned_at/i.test(error.message)) {
    const fallback = await supabaseAdmin
      .from('posts')
      .select(POST_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(limit)
    posts = fallback.data
    error = fallback.error
  }

  if (error) throw error
  if (!posts || posts.length === 0) return []

  const postIds = posts.map((p) => p.id)
  const userIds = Array.from(new Set(posts.map((p) => p.user_id)))

  const queries = [
    supabaseAdmin
      .from('profiles')
      .select('id, display_name, pronouns, avatar_url, country')
      .in('id', userIds)
      .then((r) => r),
    supabaseAdmin
      .from('likes')
      .select('post_id')
      .in('post_id', postIds)
      .then((r) => r),
    supabaseAdmin
      .from('comments')
      .select('post_id')
      .in('post_id', postIds)
      .then((r) => r),
  ]

  if (userId) {
    queries.push(
      supabaseAdmin
        .from('likes')
        .select('post_id')
        .eq('user_id', userId)
        .in('post_id', postIds)
        .then((r) => r)
    )
  }

  const results = await Promise.all(queries)
  const [profilesResult, likesResult, commentsResult, userLikesResult] = results

  const profileMap = new Map<string, any>()
  profilesResult.data?.forEach((p: any) => profileMap.set(p.id, p))

  const likeCountMap = new Map<string, number>()
  likesResult.data?.forEach((like: any) => {
    likeCountMap.set(like.post_id, (likeCountMap.get(like.post_id) || 0) + 1)
  })

  const commentCountMap = new Map<string, number>()
  commentsResult.data?.forEach((comment: any) => {
    commentCountMap.set(
      comment.post_id,
      (commentCountMap.get(comment.post_id) || 0) + 1
    )
  })

  const userLikedPosts = new Set<string>()
  userLikesResult?.data?.forEach((like: any) => {
    userLikedPosts.add(like.post_id)
  })

  return posts.map((post) => ({
    id: post.id,
    content: post.content,
    tags: post.tags || [],
    content_warning: post.content_warning_text,
    media_url: post.media_url,
    media_urls: post.media_urls || (post.media_url ? [post.media_url] : []),
    media_type: post.media_type,
    created_at: post.created_at,
    pinned: Boolean((post as { pinned_at?: string | null }).pinned_at),
    author: {
      id: post.user_id,
      display_name: profileMap.get(post.user_id)?.display_name || 'Space Whale',
      pronouns: profileMap.get(post.user_id)?.pronouns || null,
      avatar_url: profileMap.get(post.user_id)?.avatar_url || null,
      country: profileMap.get(post.user_id)?.country || null,
    },
    likes_count: likeCountMap.get(post.id) || 0,
    comments_count: commentCountMap.get(post.id) || 0,
    is_liked: userLikedPosts.has(post.id),
  }))
}

export async function GET(request: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const { userId: authUserId } = await verifyAuthUserOptional(request)

    const { searchParams } = new URL(request.url)
    const limit = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get('limit') || '25', 10))
    )
    const queryUserId = searchParams.get('userId')

    if (queryUserId && authUserId) {
      const mismatch = assertMatchingUserId(authUserId, queryUserId)
      if (mismatch) return mismatch
    }

    const userId = authUserId ?? queryUserId ?? null

    let enriched: any[] = []

    try {
      enriched = await fetchFeedViaRpc(supabaseAdmin, userId, limit)
    } catch (rpcError) {
      console.warn('Feed RPC unavailable, using legacy queries:', rpcError)
      enriched = await fetchFeedLegacy(supabaseAdmin, userId, limit)
    }

    enriched = await withSignedJournalMedia(enriched, supabaseAdmin)

    const cacheHeaders = userId
      ? { 'Cache-Control': 'private, max-age=30, stale-while-revalidate=60' }
      : { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' }

    return NextResponse.json(
      { success: true, data: enriched },
      { headers: cacheHeaders }
    )
  } catch (e: any) {
    console.error('API error fetching posts:', e)
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    )
  }
}
