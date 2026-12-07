-- Ratings: moderation, limits and performance -------------------------------

ALTER TABLE public.ratings ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.ratings
  ADD CONSTRAINT ratings_comment_len CHECK (comment IS NULL OR char_length(comment) <= 280);
CREATE INDEX IF NOT EXISTS ratings_node_idx ON public.ratings (osm_node_id);

-- Hidden ratings (moderated) disappear for everyone except their author.
DROP POLICY IF EXISTS "Ratings readable by all" ON public.ratings;
CREATE POLICY "Ratings readable unless hidden" ON public.ratings
  FOR SELECT TO anon, authenticated
  USING (hidden = false OR auth.uid() = user_id);

-- Users may only change the stars and the comment of their own rating
-- (so nobody can un-hide a moderated rating or move it to another place).
REVOKE UPDATE ON public.ratings FROM authenticated;
GRANT UPDATE (rating, comment) ON public.ratings TO authenticated;

-- Reports of inappropriate comments (Google Play requires this for user-generated content).
-- Only the server / dashboard reads them: set ratings.hidden = true to take a rating down.
CREATE TABLE IF NOT EXISTS public.rating_reports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rating_id   UUID NOT NULL REFERENCES public.ratings(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  reason      TEXT NOT NULL DEFAULT 'inappropriate',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (rating_id, reporter_id)
);
ALTER TABLE public.rating_reports ENABLE ROW LEVEL SECURITY;
GRANT INSERT ON public.rating_reports TO authenticated;
GRANT ALL ON public.rating_reports TO service_role;
CREATE POLICY "Users report as themselves" ON public.rating_reports
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);
