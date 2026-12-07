CREATE FUNCTION public.get_public_ratings(_osm_node_id bigint)
RETURNS TABLE (id uuid, rating smallint, comment text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT r.id, r.rating, r.comment, r.created_at
  FROM public.ratings AS r
  WHERE r.osm_node_id = _osm_node_id AND _osm_node_id > 0
  ORDER BY r.created_at DESC, r.id
  LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.get_public_ratings(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_ratings(bigint) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_public_ratings(bigint) IS 'Public per-crossing reviews, limited to non-author fields; direct ratings reads remain owner-only.';
DROP POLICY "Ratings readable by all" ON public.ratings;
CREATE POLICY "Authors read own ratings" ON public.ratings
FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);
REVOKE SELECT ON public.ratings FROM anon;