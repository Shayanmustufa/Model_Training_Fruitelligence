"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import L from "leaflet";
import { areaHectares, zoneGeometryIssue } from "@/lib/operations/geofencing-map";
import type { Zone, ZoneKind } from "@/lib/operations/geofencing";
import { coversEdge, type Boundary, type Position } from "@/lib/operations/workflow";
import styles from "./geofencing.module.css";

const handleIcon = L.divIcon({ className: styles.vertex, iconSize: [15, 15] });
const rectangle = (a: Position, b: Position): Position[] => [a, [b[0], a[1]], b, [a[0], b[1]]];
const polygon = (points: Position[]): Boundary => ({ type: "Polygon", coordinates: [[...points, points[0]]] });
const toLatLng = ([lng, lat]: Position): L.LatLngTuple => [lat, lng];

export default function GeofenceDrawing({ map, shape, kind, zones, farmId, onDraw }: {
  map: L.Map; shape: "Polygon" | "Rectangle"; kind: ZoneKind; zones: Zone[]; farmId?: string;
  onDraw: (boundary: Boundary | null) => void;
}) {
  const t = useTranslations("geofencing");
  const format = useFormatter();
  const [points, setPoints] = useState<Position[]>([]);
  const [finished, setFinished] = useState(false);
  const draft = points.length >= 3 ? polygon(points) : null;
  const issue = draft && zoneGeometryIssue(kind, draft, zones, farmId);
  const invalid = issue !== null;
  const parent = issue === "outsideFarm" ? zones.find(zone => zone.id === farmId) : undefined;

  useEffect(() => {
    if (finished) return;
    const addPoint = (event: L.LeafletMouseEvent) => {
      const next: Position = [event.latlng.wrap().lng, event.latlng.lat];
      if (shape === "Rectangle" && points.length === 1) {
        setPoints(rectangle(points[0], next));
        setFinished(true);
      } else if (points.length < 500) setPoints(previous => [...previous, next]);
    };
    map.doubleClickZoom.disable();
    map.on("click", addPoint);
    return () => { map.off("click", addPoint); map.doubleClickZoom.enable(); };
  }, [map, shape, finished, points]);

  useEffect(() => {
    onDraw(finished && points.length >= 3 ? polygon(points) : null);
  }, [finished, points, onDraw]);

  useEffect(() => {
    const layers = L.layerGroup().addTo(map);
    const visual = points.length >= 3 ? L.polygon(points.map(toLatLng), {
      color: invalid && !parent ? "#ef6060" : "#ffc35e", fillOpacity: .23, weight: 3, interactive: false,
    }).addTo(layers) : L.polyline(points.map(toLatLng), { color: "#ffc35e", weight: 3, interactive: false }).addTo(layers);
    if (parent) {
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        if (!coversEdge(parent.boundary, a, b)) {
          L.polyline([toLatLng(a), toLatLng(b)], { color: "#ff5f5f", weight: 6, interactive: false }).addTo(layers);
        }
      }
    }
    for (const [index, point] of points.entries()) {
      const marker = L.marker(toLatLng(point), {
        icon: handleIcon, draggable: finished, keyboard: false, interactive: finished,
      }).addTo(layers);
      const move = () => {
        const position = marker.getLatLng().wrap();
        const next: Position = [position.lng, position.lat];
        if (shape === "Rectangle") return rectangle(next, points[(index + 2) % 4]);
        return points.map((item, itemIndex) => itemIndex === index ? next : item);
      };
      marker.on("drag", () => visual.setLatLngs(move().map(toLatLng)));
      marker.on("dragend", () => setPoints(move()));
    }
    return () => { layers.remove(); };
  }, [map, finished, points, invalid, parent, shape]);

  return <div className={styles.drawHud}>
    <div aria-live="polite">
      <strong>{t(finished ? "dragVertices" : shape === "Rectangle" ? "mapRectangle" : "mapPolygon")}</strong>
      {draft && <span>{t("draftArea", { area: format.number(areaHectares(draft), { maximumFractionDigits: 3 }) })}</span>}
      {issue && <p className={styles.drawError}>{t(issue)}</p>}
    </div>
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} disabled={!points.length} onClick={() => {
        if (shape === "Rectangle" && finished) setPoints([points[0]]);
        else setPoints(previous => previous.slice(0, -1));
        setFinished(false);
      }}>{t("undoPoint")}</button>
      {shape === "Polygon" && !finished && <button type="button" className={styles.primary}
        onClick={() => setFinished(true)} disabled={points.length < 3}>{t("finishDrawing")}</button>}
    </div>
  </div>;
}
