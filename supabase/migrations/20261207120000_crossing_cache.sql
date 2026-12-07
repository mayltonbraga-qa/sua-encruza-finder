-- Cache of crossings found through Overpass, one row per (map grid cell, radius).
-- Only the server (service role) reads/writes it: RLS on, no policies, no grants to anon/authenticated.
CREATE TABLE IF NOT EXISTS public.crossing_cache (
  cache_key  TEXT PRIMARY KEY,
  payload    JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.crossing_cache ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.crossing_cache TO service_role;
CREATE INDEX IF NOT EXISTS crossing_cache_fetched_idx ON public.crossing_cache (fetched_at);
