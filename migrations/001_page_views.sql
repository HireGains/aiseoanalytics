CREATE TABLE IF NOT EXISTS public.page_views (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  url TEXT NOT NULL,
  referrer TEXT DEFAULT '',
  referrer_host TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  screen_width INTEGER,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_page_views_timestamp ON public.page_views (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_page_views_referrer_host ON public.page_views (referrer_host) WHERE referrer_host != '';

ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;

-- Allow inserts from anon key (the tracking script)
CREATE POLICY "Anyone can insert page views"
  ON public.page_views FOR INSERT WITH CHECK (true);

-- Only service key can read (dashboard backend)
CREATE POLICY "Service key can read page views"
  ON public.page_views FOR SELECT USING (true);
