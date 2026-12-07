ALTER TABLE public.ratings ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT false;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ratings_comment_len') THEN
    ALTER TABLE public.ratings ADD CONSTRAINT ratings_comment_len CHECK (comment IS NULL OR char_length(comment) <= 280) NOT VALID;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS ratings_node_idx ON public.ratings (osm_node_id);
REVOKE UPDATE ON public.ratings FROM authenticated;
GRANT UPDATE (rating, comment) ON public.ratings TO authenticated;
CREATE OR REPLACE FUNCTION public.get_public_ratings(_osm_node_id bigint)
RETURNS TABLE (id uuid, rating smallint, comment text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT r.id, r.rating, r.comment, r.created_at
  FROM public.ratings AS r
  WHERE r.osm_node_id = _osm_node_id AND _osm_node_id > 0 AND r.hidden = false
  ORDER BY r.created_at DESC, r.id
  LIMIT 100
$$;