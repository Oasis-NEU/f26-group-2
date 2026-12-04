// Shrinks a listing photo in the browser before it's uploaded (KAN-41).
//
// Phone photos are often 3–5 MB and 4000+ px wide, far bigger than any card or
// gallery shows. Scaling to 1600 px on the long side and re-saving as JPEG
// usually brings them to a few hundred KB, so pages load faster on phones and
// the Supabase storage and bandwidth limits last longer.
//
// Re-saving through a canvas also drops the photo's hidden metadata (EXIF),
// including the GPS location many phones store, so a listing photo can't
// reveal where the seller lives.

const MAX_SIDE = 1600
const JPEG_QUALITY = 0.82

// Animated GIFs would lose their animation, so they're uploaded as they are.
const KEEP_AS_IS = ['image/gif']

// Decodes the file into something a canvas can draw, with the photo turned
// the right way up (phones often store rotation separately from the pixels).
async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // Some browsers don't support the options; fall back to an <img>.
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function toBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
}

// Returns a smaller JPEG version of the photo, or the original file when it
// can't be decoded (the upload's own checks then decide) or when shrinking
// wouldn't make it smaller.
export async function resizePhoto(file) {
  if (!file.type.startsWith('image/') || KEEP_AS_IS.includes(file.type)) return file

  let source
  try {
    source = await decode(file)
  } catch {
    return file
  }

  const width = source.naturalWidth || source.width
  const height = source.naturalHeight || source.height
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)

  const context = canvas.getContext('2d')
  // JPEG has no transparency; without this, see-through parts of a PNG turn black.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  source.close?.()

  const blob = await toBlob(canvas)
  if (!blob) return file
  // A small photo that's already well compressed can come out bigger.
  if (scale === 1 && blob.size >= file.size) return file

  const name = `${file.name.replace(/\.[^.]*$/, '') || 'photo'}.jpg`
  return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() })
}
