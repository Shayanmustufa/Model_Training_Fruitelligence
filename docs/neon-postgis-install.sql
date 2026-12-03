-- Owner-only companion migration for a branch with PostGIS in public.
-- Run after the base Drizzle migrations and the read-only rehearsal.
BEGIN;

CREATE SCHEMA IF NOT EXISTS exhibition_spatial;
REVOKE ALL ON SCHEMA exhibition_spatial FROM PUBLIC;

CREATE TABLE IF NOT EXISTS exhibition_spatial.boundary_revisions (
  site_id text NOT NULL REFERENCES public.exhibition_operation_sites(id),
  scope text NOT NULL CHECK (scope IN ('farm', 'original', 'named')),
  plot_id text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  boundary public.geometry(Polygon, 4326) NOT NULL,
  square_metres double precision NOT NULL CHECK (square_metres > 0),
  PRIMARY KEY (site_id, scope, plot_id, revision)
);

CREATE INDEX IF NOT EXISTS exhibition_boundary_geometry_idx
  ON exhibition_spatial.boundary_revisions USING gist (boundary);

CREATE OR REPLACE FUNCTION exhibition_spatial.sync_boundaries(site text, snapshot jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  item record;
  shape public.geometry;
  previous public.geometry;
  farm public.geometry;
  square_metres double precision;
BEGIN
  FOR item IN
    WITH sources AS (
      SELECT 'farm'::text AS scope, ''::text AS plot_id, snapshot -> 'boundaries' -> 'farm' AS revisions
      UNION ALL SELECT 'original', '', snapshot -> 'boundaries' -> 'plot'
      UNION ALL SELECT 'named', plot ->> 'id', plot -> 'boundaries'
        FROM jsonb_array_elements(COALESCE(snapshot -> 'plots', '[]'::jsonb)) AS plots(plot)
    )
    SELECT scope, plot_id, data, ordinal::integer AS revision, ordinal = jsonb_array_length(revisions) AS latest
    FROM sources
    CROSS JOIN LATERAL jsonb_array_elements(revisions) WITH ORDINALITY AS values_at_revision(data, ordinal)
    ORDER BY CASE WHEN scope = 'farm' THEN 0 ELSE 1 END, scope, plot_id, ordinal
  LOOP
    shape := public.ST_GeomFromGeoJSON(item.data);
    IF shape IS NULL OR public.ST_SRID(shape) <> 4326 OR public.ST_GeometryType(shape) <> 'ST_Polygon'
         OR NOT public.ST_IsValid(shape) THEN
      RAISE EXCEPTION 'Invalid polygon for site %, plot %, revision %', site, item.plot_id, item.revision USING ERRCODE = '23514';
    END IF;
    square_metres := public.ST_Area(shape::public.geography);
    IF square_metres <= 0 THEN
      RAISE EXCEPTION 'Boundary area must be positive' USING ERRCODE = '23514';
    END IF;
    IF item.latest THEN
      IF item.scope = 'farm' THEN
        farm := shape;
      ELSIF farm IS NULL OR NOT public.ST_Covers(farm, shape) THEN
        RAISE EXCEPTION 'Current plot boundary falls outside the farm' USING ERRCODE = '23514';
      END IF;
    END IF;

    SELECT boundary INTO previous FROM exhibition_spatial.boundary_revisions
      WHERE site_id = site AND scope = item.scope AND plot_id = item.plot_id AND revision = item.revision;
    IF FOUND THEN
      IF NOT public.ST_OrderingEquals(previous, shape) THEN
        RAISE EXCEPTION 'Boundary revision already exists with different coordinates' USING ERRCODE = '23514';
      END IF;
    ELSE
      INSERT INTO exhibition_spatial.boundary_revisions (site_id, scope, plot_id, revision, boundary, square_metres)
      VALUES (site, item.scope, item.plot_id, item.revision, shape, square_metres);
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION exhibition_spatial.sync_site_boundaries()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.snapshot -> 'boundaries' IS NOT DISTINCT FROM NEW.snapshot -> 'boundaries'
       AND OLD.snapshot -> 'plots' IS NOT DISTINCT FROM NEW.snapshot -> 'plots' THEN
      RETURN NEW;
    END IF;
  END IF;
  PERFORM exhibition_spatial.sync_boundaries(NEW.id, NEW.snapshot);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION exhibition_spatial.sync_boundaries(text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION exhibition_spatial.sync_site_boundaries() FROM PUBLIC;

LOCK TABLE public.exhibition_operation_sites IN SHARE ROW EXCLUSIVE MODE;
SELECT exhibition_spatial.sync_boundaries(id, snapshot) FROM public.exhibition_operation_sites;

DROP TRIGGER IF EXISTS exhibition_sync_site_boundaries ON public.exhibition_operation_sites;
CREATE TRIGGER exhibition_sync_site_boundaries
AFTER INSERT OR UPDATE OF snapshot ON public.exhibition_operation_sites
FOR EACH ROW EXECUTE FUNCTION exhibition_spatial.sync_site_boundaries();

COMMIT;
