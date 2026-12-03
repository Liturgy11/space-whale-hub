'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { secureFetch } from '@/lib/secure-fetch'
import { supabase } from '@/lib/supabase'
import {
  GALLERY_ALLOWED_TYPES,
  GALLERY_MAX_UPLOAD_BYTES,
  type EditableGalleryPiece,
  type GalleryNamePreference,
} from '@/lib/gallery-pieces'

interface GalleryUploadModalProps {
  onClose: () => void
  /** Called after a piece is added or edited, so the list can refresh. */
  onSaved: () => void
  /** When set, the form edits this piece's details instead of adding a new one. */
  editing?: EditableGalleryPiece | null
}

const inputClass =
  'w-full rounded-lg border border-space-whale-lavender/40 bg-white px-3 py-2 text-sm text-space-whale-navy font-space-whale-body focus:outline-none focus:ring-2 focus:ring-space-whale-purple/40'

async function readImageSize(file: File): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file)
  try {
    return await new Promise((resolve, reject) => {
      const img = new window.Image()
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
      img.onerror = () => reject(new Error('Could not read that image'))
      img.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function GalleryUploadModal({ onClose, onSaved, editing = null }: GalleryUploadModalProps) {
  const isEdit = Boolean(editing)

  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [title, setTitle] = useState(editing?.title ?? '')
  const [medium, setMedium] = useState(editing?.medium ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [artistName, setArtistName] = useState(editing?.artistName ?? '')
  const [namePreference, setNamePreference] = useState<GalleryNamePreference>(
    editing?.namePreference ?? 'named'
  )
  const [contentNote, setContentNote] = useState(editing?.contentNote ?? '')
  const [consent, setConsent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const onPickFile = (picked: File | null) => {
    setError(null)
    if (!picked) {
      setFile(null)
      return
    }
    if (!GALLERY_ALLOWED_TYPES[picked.type]) {
      setError('Please choose a JPG, PNG, WebP or GIF image.')
      setFile(null)
      return
    }
    if (picked.size > GALLERY_MAX_UPLOAD_BYTES) {
      setError('That image is over 15 MB. Please choose a smaller version.')
      setFile(null)
      return
    }
    setFile(picked)
  }

  const saveEdit = async () => {
    const res = await secureFetch('/api/gallery/update-piece', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editing!.id,
        title,
        medium,
        description,
        artistName,
        namePreference,
        contentNote,
      }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Could not save changes')
  }

  const addPiece = async () => {
    if (!file) throw new Error('Choose an image first.')
    if (!consent) throw new Error('Please confirm the artist has agreed to this piece being shown.')

    setStatus('Reading image…')
    const { width, height } = await readImageSize(file)

    setStatus('Uploading…')
    const signRes = await secureFetch('/api/gallery/sign-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: file.type, fileSize: file.size }),
    })
    const signJson = await signRes.json()
    if (!signRes.ok || !signJson.success) {
      throw new Error(signJson.error || 'Could not start upload')
    }

    const { path, token } = signJson.data as { path: string; token: string }
    const { error: uploadError } = await supabase.storage
      .from('gallery')
      .uploadToSignedUrl(path, token, file, { contentType: file.type })
    if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`)

    setStatus('Saving…')
    const createRes = await secureFetch('/api/gallery/create-piece', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path,
        width,
        height,
        title,
        medium,
        description,
        artistName,
        namePreference,
        contentNote,
        consentConfirmed: consent,
      }),
    })
    const createJson = await createRes.json()
    if (!createRes.ok || !createJson.success) {
      throw new Error(createJson.error || 'Could not save piece')
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!isEdit && !file) return setError('Choose an image first.')
    if (namePreference !== 'anonymous' && !artistName.trim()) {
      return setError('Add the artist name, or choose "Shared anonymously".')
    }

    setSaving(true)
    try {
      if (isEdit) {
        setStatus('Saving…')
        await saveEdit()
      } else {
        await addPiece()
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
      setStatus(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={() => !saving && onClose()}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-space-whale-heading text-space-whale-navy">
            {isEdit ? 'Edit piece' : 'Add a gallery piece'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-40"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isEdit ? (
          <img
            src={editing!.src}
            alt="Current image"
            className="mx-auto max-h-56 w-auto rounded-lg object-contain"
          />
        ) : (
          <div>
            <input
              type="file"
              accept={Object.keys(GALLERY_ALLOWED_TYPES).join(',')}
              onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
              disabled={saving}
              className="block w-full text-sm text-space-whale-navy file:mr-3 file:rounded-full file:border-0 file:bg-space-whale-purple/10 file:px-4 file:py-2 file:text-sm file:text-space-whale-purple"
            />
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Preview"
                className="mt-3 max-h-56 w-auto mx-auto rounded-lg object-contain"
              />
            )}
          </div>
        )}

        <input
          className={inputClass}
          placeholder="Title (optional)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={saving}
        />
        <input
          className={inputClass}
          placeholder="Medium, e.g. acrylic on canvas (optional)"
          value={medium}
          onChange={(e) => setMedium(e.target.value)}
          disabled={saving}
        />
        <textarea
          className={inputClass}
          placeholder="Description or artist's note (optional)"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={saving}
        />

        <div className="space-y-2">
          <label className="block text-sm text-space-whale-navy font-space-whale-body">
            Artist name
            <input
              className={`${inputClass} mt-1`}
              placeholder="Name as the artist wants it shown"
              value={artistName}
              onChange={(e) => setArtistName(e.target.value)}
              disabled={saving || namePreference === 'anonymous'}
            />
          </label>
          <select
            className={inputClass}
            value={namePreference}
            onChange={(e) => setNamePreference(e.target.value as GalleryNamePreference)}
            disabled={saving}
          >
            <option value="named">Show full name</option>
            <option value="initials">Show initials only</option>
            <option value="anonymous">Shared anonymously</option>
          </select>
        </div>

        <input
          className={inputClass}
          placeholder="Content note (optional). Blurs the image until viewed."
          value={contentNote}
          onChange={(e) => setContentNote(e.target.value)}
          disabled={saving}
        />

        {!isEdit && (
          <label className="flex items-start gap-3 rounded-lg bg-space-whale-lavender/10 p-3 text-sm text-space-whale-navy font-space-whale-body">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              disabled={saving}
              className="mt-0.5"
            />
            <span>
              The artist has agreed to this piece being shown in the Space Whale gallery, and knows they can
              ask for it to be removed at any time.
            </span>
          </label>
        )}

        {error && <p className="text-sm text-red-600 font-space-whale-body">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          {saving && status && (
            <span className="text-xs text-space-whale-purple/70 font-space-whale-body">{status}</span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-space-whale-navy px-5 py-2.5 text-sm font-space-whale-accent text-white hover:bg-space-whale-purple transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add to gallery'}
          </button>
        </div>
      </form>
    </div>
  )
}
