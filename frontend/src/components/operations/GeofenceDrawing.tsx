"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import L from "leaflet";
import { areaHectares, zoneGeometryIssue } from "@/lib/operations/geofencing-map";
import type { Zone, ZoneKind } from "@/lib/operations/geofencing";
import { coversEdge, type Boundary, type Position } from "@/lib/operations/workflow";
import styles from "./geofencing.module.css";

const handleIcon = L.divIcon({ className: styles.vertex, iconSize: [24, 24], iconAnchor: [12, 12] });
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
  const [longitude, setLongitude] = useState("");
  const [latitude, setLatitude] = useState("");
  const [coordinateError, setCoordinateError] = useState(false);
  const [coordinateDrafts, setCoordinateDrafts] = useState<Record<string, string>>({});
  const draft = points.length >= 3 ? polygon(points) : null;
  const issue = draft && zoneGeometryIssue(kind, draft, zones, farmId);
  const invalid = Boolean(issue);
  const parent = issue === "outsideFarm" ? zones.find(zone => zone.id === farmId) : undefined;

  function addCoordinates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const lng = Number(longitude), lat = Number(latitude);
    if (!longitude.trim() || !latitude.trim() || !Number.isFinite(lng) || !Number.isFinite(lat) ||
      lng < -180 || lng > 180 || lat < -90 || lat > 90 ||
      (shape === "Rectangle" && points.length >= 4) || (shape === "Polygon" && points.length >= 500)) {
      setCoordinateError(true);
      return;
    }
    setCoordinateError(false);
    setPoints(current => shape === "Rectangle" && current.length === 1
      ? rectangle(current[0], [lng, lat])
      : [...current, [lng, lat]]);
    setFinished(shape === "Rectangle" ? points.length === 1 : false);
    setLongitude("");
    setLatitude("");
  }

  function editCoordinate(index: number, axis: 0 | 1, raw: string) {
    const value = Number(raw);
    const limit = axis === 0 ? 180 : 90;
    if (!raw.trim() || !Number.isFinite(value) || value < -limit || value > limit) return false;
    setPoints(current => {
      if (shape === "Rectangle" && current.length === 4) {
        const a: Position = [...current[0]], b: Position = [...current[2]];
        if (index === 0) a[axis] = value;
        if (index === 1) axis === 0 ? b[0] = value : a[1] = value;
        if (index === 2) b[axis] = value;
        if (index === 3) axis === 0 ? a[0] = value : b[1] = value;
        return rectangle(a, b);
      }
      return current.map((point, pointIndex): Position => pointIndex === index
        ? (axis === 0 ? [value, point[1]] : [point[0], value])
        : point);
    });
    setCoordinateDrafts(current => {
      const next = { ...current };
      delete next[`${index}-${axis}`];
      return next;
    });
    setCoordinateError(false);
    return true;
  }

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
        icon: handleIcon, draggable: finished, keyboard: finished, interactive: finished,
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
      <span>{t("mapPointCount", { count: points.length })}</span>
      {draft && <span>{t("draftArea", { area: format.number(areaHectares(draft), { maximumFractionDigits: 3 }) })}</span>}
      {issue && <p className={styles.drawError}>{t(issue)}</p>}
    </div>
    <form className={styles.coordinateForm} onSubmit={addCoordinates}>
      <label>{t("longitude")}<input aria-label={t("longitude")} aria-invalid={coordinateError} aria-describedby={coordinateError ? "boundary-coordinate-error" : undefined} type="number" inputMode="decimal" min="-180" max="180" step="any" value={longitude} onChange={event => setLongitude(event.target.value)} required /></label>
      <label>{t("latitude")}<input aria-label={t("latitude")} aria-invalid={coordinateError} aria-describedby={coordinateError ? "boundary-coordinate-error" : undefined} type="number" inputMode="decimal" min="-90" max="90" step="any" value={latitude} onChange={event => setLatitude(event.target.value)} required /></label>
      <button type="submit" className={styles.secondary} disabled={(shape === "Rectangle" && points.length >= 4) || (shape === "Polygon" && points.length >= 500)}>{t("addCoordinate")}</button>
    </form>
    {coordinateError && <p id="boundary-coordinate-error" className={styles.drawError} role="alert">{t("coordinateRangeError")}</p>}
    {points.length > 0 && <fieldset className={styles.pointEditor}>
      <legend>{t("boundaryCoordinates")}</legend>
      {points.map((point, index) => <div className={styles.coordinateRow} key={index}>
        <span>{t("pointNumber", { number: index + 1 })}</span>
        <label>{t("longitude")}<input aria-label={t("pointLongitude", { number: index + 1 })} aria-invalid={coordinateError} aria-describedby={coordinateError ? "boundary-coordinate-error" : undefined} inputMode="decimal" value={coordinateDrafts[`${index}-0`] ?? String(point[0])}
          onChange={event => setCoordinateDrafts(current => ({ ...current, [`${index}-0`]: event.target.value }))}
          onBlur={event => { if (!editCoordinate(index, 0, event.currentTarget.value)) setCoordinateError(true); }} /></label>
        <label>{t("latitude")}<input aria-label={t("pointLatitude", { number: index + 1 })} aria-invalid={coordinateError} aria-describedby={coordinateError ? "boundary-coordinate-error" : undefined} inputMode="decimal" value={coordinateDrafts[`${index}-1`] ?? String(point[1])}
          onChange={event => setCoordinateDrafts(current => ({ ...current, [`${index}-1`]: event.target.value }))}
          onBlur={event => { if (!editCoordinate(index, 1, event.currentTarget.value)) setCoordinateError(true); }} /></label>
      </div>)}
    </fieldset>}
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
