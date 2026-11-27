-- Fix Orbit/Constellation images: public buckets still need a SELECT policy
-- for object access in practice. Journal stays private.
-- Accept Security Advisor "listing" warnings for posts/archive (community media).
-- Run in Supabase SQL Editor.

-- Ensure buckets are public
UPDATE storage.buckets
SET public = true
WHERE id IN ('posts', 'archive');

-- Public read (required for /object/public/... to load in browsers)
DROP POLICY IF EXISTS "Anyone can view post media" ON storage.objects;
CREATE POLICY "Anyone can view post media"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'posts');

DROP POLICY IF EXISTS "Anyone can view archive media" ON storage.objects;
CREATE POLICY "Anyone can view archive media"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'archive');
