import crypto from 'node:crypto'
import multer from 'multer'
import { query } from './db.js'
import { supabase } from './supabase.js'
import { logAction } from './activity.js'

const BUCKET = 'branding'
const MAX_LOGO_BYTES = 2 * 1024 * 1024 // 2 MB, same as the bucket

// Multer receives the uploaded file and keeps it in memory
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_LOGO_BYTES, files: 1 },
})

// Work out the REAL type of an image from its first bytes,
// because a file's name or declared type can be faked.
function detectImageType(buffer) {
  if (buffer.length < 12) return null
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  if (isPng) return { type: 'image/png', ext: 'png' }
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  if (isJpeg) return { type: 'image/jpeg', ext: 'jpg' }
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  if (isWebp) return { type: 'image/webp', ext: 'webp' }
  return null
}

// GET /api/settings  (PUBLIC: the login screen needs it before anyone signs in)
// Returns only the school name and the logo address, nothing else.
export async function getSettings(req, res) {
  try {
    const result = await query('select school_name, logo_url from school_settings limit 1')
    const row = result.rows[0]
    res.json({
      schoolName: row?.school_name ?? 'SSAS',
      logoUrl: row?.logo_url ?? null,
    })
  } catch (error) {
    console.error('Get settings failed:', error.message)
    res.status(500).json({ message: 'Could not load the settings.' })
  }
}

// PUT /api/settings   body: { schoolName }   (root only)
export async function updateSettings(req, res) {
  const schoolName = String(req.body?.schoolName ?? '').trim()
  if (schoolName.length < 2 || schoolName.length > 100) {
    return res.status(400).json({ message: 'The school name must be between 2 and 100 characters.' })
  }

  try {
    const before = await query('select school_name from school_settings limit 1')
    await query('update school_settings set school_name = $1', [schoolName])
    await logAction('School name changed', `${before.rows[0]?.school_name ?? ''} -> ${schoolName}`, req.admin.email)
    res.json({ schoolName })
  } catch (error) {
    console.error('Update settings failed:', error.message)
    res.status(500).json({ message: 'Could not save the school name.' })
  }
}

// Runs Multer and turns its errors into friendly messages
export function receiveLogo(req, res, next) {
  upload.single('logo')(req, res, (error) => {
    if (!error) return next()
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'The logo must be 2 MB or smaller.' })
    }
    console.error('Upload error:', error.message)
    res.status(400).json({ message: 'Could not read the uploaded file.' })
  })
}

// POST /api/settings/logo   form field: "logo"   (root only)
export async function uploadLogo(req, res) {
  if (!req.file) {
    return res.status(400).json({ message: 'Please choose an image to upload.' })
  }

  const image = detectImageType(req.file.buffer)
  if (!image) {
    return res.status(400).json({ message: 'The logo must be a PNG, JPG or WebP image.' })
  }

  // New random name each time, so browsers never show an old cached logo
  const path = `logo-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${image.ext}`

  try {
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, req.file.buffer, { contentType: image.type, upsert: false })
    if (uploadError) {
      console.error('Storage upload failed:', uploadError.message)
      return res.status(500).json({ message: 'Could not upload the logo.' })
    }

    const logoUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl

    const old = await query('select logo_path from school_settings limit 1')
    const oldPath = old.rows[0]?.logo_path

    await query('update school_settings set logo_url = $1, logo_path = $2', [logoUrl, path])

    // Only after everything worked, remove the previous file
    if (oldPath) {
      const { error: removeError } = await supabase.storage.from(BUCKET).remove([oldPath])
      if (removeError) console.error('Could not delete old logo:', removeError.message)
    }

    await logAction('Logo changed', path, req.admin.email)
    res.json({ logoUrl })
  } catch (error) {
    console.error('Logo upload failed:', error.message)
    res.status(500).json({ message: 'Could not save the logo.' })
  }
}