-- Run on the authorized rehearsal branch after migration 0009
-- and after the owner has enabled PostGIS in the connection search path.
BEGIN READ ONLY;

SELECT postgis_full_version() AS extension_version;

WITH geometries AS (
  SELECT
    ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[67.10,25.10],[67.12,25.10],[67.12,25.12],[67.10,25.12],[67.10,25.10]]]}'::jsonb) AS farm,
    ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[67.10,25.10],[67.11,25.10],[67.11,25.11],[67.10,25.11],[67.10,25.10]]]}'::jsonb) AS shared_edge_plot,
    ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[67.115,25.115],[67.13,25.115],[67.13,25.13],[67.115,25.13],[67.115,25.115]]]}'::jsonb) AS outside_plot,
    ST_GeomFromGeoJSON('{"type":"Polygon","coordinates":[[[67.10,25.10],[67.12,25.12],[67.10,25.12],[67.12,25.10],[67.10,25.10]]]}'::jsonb) AS crossing
)
SELECT ST_SRID(farm) = 4326 AS longitude_latitude,
       ST_IsValid(farm) AND ST_IsValid(shared_edge_plot) AS simple_polygons_valid,
       ST_Covers(farm, shared_edge_plot) AS shared_edge_permitted,
       NOT ST_Covers(farm, outside_plot) AS exterior_detected,
       NOT ST_IsValid(crossing) AS self_intersection_detected,
       ST_Area(shared_edge_plot::geography) > 0 AS area_in_square_metres
FROM geometries;

WITH snapshots AS (
  SELECT id AS site_id,
         snapshot -> 'boundaries' -> 'farm' -> -1 AS farm,
         snapshot -> 'boundaries' -> 'plot' -> -1 AS original_plot,
         snapshot -> 'plots' AS plots
  FROM exhibition_operation_sites
), latest_plots AS (
  SELECT site_id, farm, 'original' AS plot_scope, NULL::text AS plot_id, original_plot AS boundary
  FROM snapshots WHERE original_plot IS NOT NULL
  UNION ALL
  SELECT site_id, farm, 'named', data ->> 'id', data -> 'boundaries' -> -1
  FROM snapshots
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(plots, '[]'::jsonb)) AS entries(data)
), parsed AS (
  SELECT site_id, plot_scope, plot_id,
         ST_GeomFromGeoJSON(farm) AS farm_geometry,
         ST_GeomFromGeoJSON(boundary) AS plot_geometry
  FROM latest_plots
)
SELECT site_id, plot_scope, plot_id,
       COALESCE(ST_IsValid(farm_geometry), false) AS farm_valid,
       COALESCE(ST_IsValid(plot_geometry), false) AS plot_valid,
       CASE WHEN ST_IsValid(farm_geometry) AND ST_IsValid(plot_geometry)
            THEN ST_Covers(farm_geometry, plot_geometry) ELSE false END AS covered_by_farm,
       CASE WHEN ST_IsValid(plot_geometry) THEN ST_Area(plot_geometry::geography) END AS square_metres
FROM parsed
ORDER BY site_id, plot_scope, plot_id;

ROLLBACK;
