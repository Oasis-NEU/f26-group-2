import { describe, expect, it } from 'vitest'

import { fileExtension, pathFromPublicUrl } from '../../src/data/storagePaths.js'

describe('pathFromPublicUrl', () => {
  it('returns the path inside the bucket', () => {
    const url = 'https://x.supabase.co/storage/v1/object/public/avatars/u1/avatar-1.jpg?t=2'
    expect(pathFromPublicUrl('avatars', url)).toBe('u1/avatar-1.jpg')
  })
  it('returns null for other buckets or hosts', () => {
    expect(pathFromPublicUrl('avatars', 'https://picsum.photos/200')).toBeNull()
    expect(pathFromPublicUrl('avatars', undefined)).toBeNull()
  })
})

describe('fileExtension', () => {
  it('uses the file name extension, lowercased', () => {
    expect(fileExtension({ name: 'Photo.JPG', type: 'image/jpeg' })).toBe('jpg')
  })
  it('falls back to the mime type', () => {
    expect(fileExtension({ name: 'photo', type: 'image/png' })).toBe('png')
  })
})
