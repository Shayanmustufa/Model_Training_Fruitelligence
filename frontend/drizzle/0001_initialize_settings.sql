-- Runtime may update this singleton, but cannot insert or delete settings.
INSERT INTO public.app_settings (singleton, require_visitor_login)
VALUES (true, false)
ON CONFLICT (singleton) DO NOTHING;
