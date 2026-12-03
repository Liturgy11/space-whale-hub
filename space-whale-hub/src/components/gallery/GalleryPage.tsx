'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { secureFetch } from '@/lib/secure-fetch'
import {
  GALLERY_ADMIN_EMAIL,
  type EditableGalleryPiece,
  type GalleryPiece,
} from '@/lib/gallery-pieces'
import GalleryUploadModal from './GalleryUploadModal'

const SWIPE_THRESHOLD_PX = 50

function ContentNoteGate({
  piece,
  revealed,
  onReveal,
  children,
}: {
  piece: GalleryPiece
  revealed: boolean
  onReveal: () => void
  children: React.ReactNode
}) {
  if (!piece.contentNote || revealed) return <>{children}</>
  return (
    <div className="relative">
      <div className="pointer-events-none blur-xl">{children}</div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-space-whale-navy/30 p-3 text-center">
        <p className="text-xs text-white font-space-whale-body">{piece.contentNote}</p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onReveal()
          }}
          className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-space-whale-accent text-space-whale-navy hover:bg-white transition-colors"
        >
          View piece
        </button>
      </div>
    </div>
  )
}

export default function GalleryPage() {
  const { user } = useAuth()
  const isAdmin = user?.email === GALLERY_ADMIN_EMAIL

  const [pieces, setPieces] = useState<GalleryPiece[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set())
  const [showUpload, setShowUpload] = useState(false)
  const [editing, setEditing] = useState<EditableGalleryPiece | null>(null)
  const [editLoading, setEditLoading] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [mounted, setMounted] = useState(false)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  /**
   * `fresh` bypasses the CDN cache on the list endpoint, so a piece that was just
   * added or removed shows straight away rather than after the cache expires.
   */
  const loadPieces = useCallback(async (fresh = false) => {
    try {
      const url = fresh
        ? `/api/get-gallery-pieces?t=${Date.now()}`
        : '/api/get-gallery-pieces'
      const res = await fetch(url, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not load the gallery')
      setPieces(json.data as GalleryPiece[])
      setLoadError(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load the gallery')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPieces()
  }, [loadPieces])

  const reveal = (id: string) =>
    setRevealed((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })

  const count = pieces.length
  const isOpen = openIndex !== null
  const open = openIndex !== null ? pieces[openIndex] ?? null : null

  const goTo = useCallback(
    (delta: number) =>
      setOpenIndex((i) => (i === null || count === 0 ? i : (i + delta + count) % count)),
    [count]
  )

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenIndex(null)
      if (e.key === 'ArrowRight') goTo(1)
      if (e.key === 'ArrowLeft') goTo(-1)
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [isOpen, goTo])

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    touchStart.current = { x: t.clientX, y: t.clientY }
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    // Only treat clearly horizontal drags as swipes, so vertical scrolling still works
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) return
    goTo(dx < 0 ? 1 : -1)
  }

  const removeOpenPiece = async () => {
    if (!open) return
    if (!window.confirm('Remove this piece from the gallery? This deletes the image as well.')) return
    setRemoving(true)
    try {
      const res = await secureFetch('/api/gallery/delete-piece', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: open.id }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not remove piece')
      setOpenIndex(null)
      await loadPieces(true)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not remove piece')
    } finally {
      setRemoving(false)
    }
  }

  const openEditor = async () => {
    if (!open) return
    setEditLoading(true)
    try {
      const res = await secureFetch('/api/gallery/get-piece', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: open.id }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not open this piece')
      setEditing(json.data as EditableGalleryPiece)
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not open this piece')
    } finally {
      setEditLoading(false)
    }
  }

  const closeEditor = () => {
    setShowUpload(false)
    setEditing(null)
  }

  const hasInfo = (piece: GalleryPiece) =>
    Boolean(piece.title || piece.medium || piece.description || piece.attribution)

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {isAdmin && (
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={() => setShowUpload(true)}
            className="inline-flex items-center gap-2 rounded-full bg-space-whale-navy px-4 py-2 text-sm font-space-whale-accent text-white hover:bg-space-whale-purple transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add piece
          </button>
        </div>
      )}

      {loading && (
        <p className="py-12 text-center text-sm text-space-whale-purple/70 font-space-whale-body">
          Loading the gallery…
        </p>
      )}

      {!loading && loadError && (
        <p className="py-12 text-center text-sm text-red-600 font-space-whale-body">{loadError}</p>
      )}

      {!loading && !loadError && pieces.length === 0 && (
        <p className="py-12 text-center text-space-whale-purple/70 font-space-whale-body">
          The gallery is gathering work. Check back soon.
        </p>
      )}

      {/* Image-first grid: no titles on tiles, natural proportions kept */}
      {!loading && pieces.length > 0 && (
        <div className="columns-2 md:columns-3 gap-5">
          {pieces.map((piece, index) => (
            <div key={piece.id} className="mb-5 break-inside-avoid">
              <ContentNoteGate
                piece={piece}
                revealed={revealed.has(piece.id)}
                onReveal={() => reveal(piece.id)}
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(index)}
                  className="block w-full overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-space-whale-lavender/20 hover:shadow-md transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-space-whale-purple"
                  aria-label={piece.title ? `Open ${piece.title}` : 'Open piece'}
                >
                  <img
                    src={piece.src}
                    alt={piece.description || piece.title || 'Gallery piece'}
                    width={piece.width}
                    height={piece.height}
                    loading="lazy"
                    decoding="async"
                    className="block h-auto w-full"
                    style={{ aspectRatio: `${piece.width} / ${piece.height}` }}
                  />
                </button>
              </ContentNoteGate>
            </div>
          ))}
        </div>
      )}

      {/* Detail view: portalled to body so it sits above top header and mobile nav */}
      {mounted && open && openIndex !== null && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex flex-col overflow-y-auto overscroll-contain bg-space-whale-navy/95 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={open.title || 'Gallery piece'}
          onClick={() => setOpenIndex(null)}
        >
          <div
            className="sticky top-0 z-10 flex items-center justify-between bg-space-whale-navy/85 px-4 py-3 backdrop-blur-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs text-white/60 font-space-whale-body">
              {openIndex + 1} / {count}
            </span>
            <div className="flex items-center gap-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    openEditor()
                  }}
                  disabled={editLoading}
                  className="rounded-full p-2 text-white/70 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40"
                  aria-label="Edit this piece"
                  title="Edit this piece"
                >
                  <Pencil className="h-5 w-5" />
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={removeOpenPiece}
                  disabled={removing}
                  className="rounded-full p-2 text-white/70 hover:text-red-300 hover:bg-white/10 transition-colors disabled:opacity-40"
                  aria-label="Remove this piece"
                  title="Remove this piece"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpenIndex(null)}
                className="rounded-full p-2 text-white/90 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Close"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
          </div>

          <div
            className="relative flex flex-1 flex-col items-center justify-center px-4 sm:px-14 py-4"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    goTo(-1)
                  }}
                  className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full p-2 text-white/80 hover:text-white hover:bg-white/10 transition-colors sm:block"
                  aria-label="Previous piece"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    goTo(1)
                  }}
                  className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full p-2 text-white/80 hover:text-white hover:bg-white/10 transition-colors sm:block"
                  aria-label="Next piece"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </>
            )}

            <div onClick={(e) => e.stopPropagation()}>
              <ContentNoteGate
                piece={open}
                revealed={revealed.has(open.id)}
                onReveal={() => reveal(open.id)}
              >
                <img
                  src={open.src}
                  alt={open.description || open.title || 'Gallery piece'}
                  width={open.width}
                  height={open.height}
                  className="max-h-[72dvh] w-auto max-w-full select-none rounded-lg object-contain"
                  draggable={false}
                />
              </ContentNoteGate>
            </div>

            {hasInfo(open) && (
              <div
                className="w-full max-w-2xl px-2 pt-5 pb-8 font-space-whale-body text-white"
                onClick={(e) => e.stopPropagation()}
              >
                {open.title && <h2 className="text-lg font-space-whale-heading">{open.title}</h2>}
                {(open.medium || open.attribution) && (
                  <p className="mt-1 text-sm text-white/70">
                    {[open.attribution, open.medium].filter(Boolean).join(' · ')}
                  </p>
                )}
                {open.description && (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-white/85">
                    {open.description}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {mounted && (showUpload || editing) && createPortal(
        <GalleryUploadModal
          editing={editing}
          onClose={closeEditor}
          onSaved={() => loadPieces(true)}
        />,
        document.body
      )}
    </div>
  )
}
