CREATE TABLE IF NOT EXISTS public.rating_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rating_id UUID NOT NULL REFERENCES public.ratings(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL,
  reason TEXT NOT NULL DEFAULT 'inappropriate',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (rating_id, reporter_id)
);
GRANT INSERT ON public.rating_reports TO authenticated;
GRANT ALL ON public.rating_reports TO service_role;
ALTER TABLE public.rating_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users report as themselves" ON public.rating_reports
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);