-- KAN-41: enforce the listing photo rules on the server, not just in the Sell form.
--
-- The `listing-images` bucket was created in the Supabase dashboard with no
-- limits, so anyone calling Storage directly could upload any file of any size.
-- This sets:
--   * at most 5 MB per file (matches the Sell form's limit)
--   * images only: JPEG, PNG, WebP and GIF. The app resizes photos to JPEG
--     before uploading (src/utils/resizePhoto.js), so this only refuses odd
--     formats most browsers can't display anyway, such as HEIC.
--
-- Existing files aren't touched; the limits apply to new uploads.
-- Safe to run more than once.

update storage.buckets
set file_size_limit = 5242880, -- 5 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'listing-images';
