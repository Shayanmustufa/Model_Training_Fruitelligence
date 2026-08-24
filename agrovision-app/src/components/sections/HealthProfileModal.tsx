"use client";

import React, { useState, useEffect } from "react";
import { X, User, CheckCircle2, Globe } from "lucide-react";
import type { UserProfile } from "@/lib/healthRecommendations";

// ─────────────────────────────────────────────────────────────────────────────
// Country list (common countries)
// ─────────────────────────────────────────────────────────────────────────────
const COUNTRIES = [
  "Afghanistan", "Australia", "Bahrain", "Bangladesh", "Canada",
  "China", "Egypt", "France", "Germany", "India",
  "Indonesia", "Iran", "Iraq", "Jordan", "Kuwait",
  "Malaysia", "Morocco", "Netherlands", "Nigeria", "Oman",
  "Pakistan", "Philippines", "Qatar", "Saudi Arabia", "Singapore",
  "South Africa", "Turkey", "United Arab Emirates", "United Kingdom",
  "United States of America", "Yemen", "Other",
];

// ─────────────────────────────────────────────────────────────────────────────
// Health condition questions
// ─────────────────────────────────────────────────────────────────────────────
const CONDITIONS: { key: keyof Omit<UserProfile, "exists" | "country">; label: string; hint: string }[] = [
  { key: "diabetes",         label: "Diabetes / High Blood Sugar",     hint: "Type 1, Type 2, or pre-diabetes" },
  { key: "hypertension",     label: "High Blood Pressure",             hint: "Hypertension" },
  { key: "anemia",           label: "Anemia / Iron Deficiency",        hint: "Low iron or hemoglobin levels" },
  { key: "digestive_issues", label: "Digestive Issues",                hint: "Constipation, IBS, or gut problems" },
  { key: "heart_disease",    label: "Heart Disease",                   hint: "Coronary artery disease or high cholesterol" },
  { key: "kidney_disease",   label: "Kidney Disease",                  hint: "Chronic kidney disease or renal issues" },
  { key: "obesity",          label: "Obesity / Weight Management",     hint: "BMI ≥ 30 or actively managing weight" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────────────────
interface HealthProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (profile: UserProfile) => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
export default function HealthProfileModal({
  isOpen,
  onClose,
  onSaved,
}: HealthProfileModalProps) {
  const [country, setCountry] = useState("");
  const [conditions, setConditions] = useState<Record<string, boolean>>({
    diabetes: false,
    hypertension: false,
    anemia: false,
    digestive_issues: false,
    heart_disease: false,
    kidney_disease: false,
    obesity: false,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  // ── Load existing profile on open ─────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    setSaved(false);

  const LS_KEY = "fruitelligence_health_profile";

    const loadProfile = async () => {
      setLoading(true);
      try {
        // 1. Check localStorage first (instant, no network)
        const stored = localStorage.getItem(LS_KEY);
        if (stored) {
          const data = JSON.parse(stored);
          setCountry(data.country ?? "");
          setConditions({
            diabetes:         !!data.diabetes,
            hypertension:     !!data.hypertension,
            anemia:           !!data.anemia,
            digestive_issues: !!data.digestive_issues,
            heart_disease:    !!data.heart_disease,
            kidney_disease:   !!data.kidney_disease,
            obesity:          !!data.obesity,
          });
          setLoading(false);
          return;
        }

        // 2. Fallback to backend (first visit or cleared storage)
        const res = await fetch("/api/profile", { cache: "no-store" });
        const data = await res.json();
        if (data.exists) {
          setCountry(data.country ?? "");
          setConditions({
            diabetes:         !!data.diabetes,
            hypertension:     !!data.hypertension,
            anemia:           !!data.anemia,
            digestive_issues: !!data.digestive_issues,
            heart_disease:    !!data.heart_disease,
            kidney_disease:   !!data.kidney_disease,
            obesity:          !!data.obesity,
          });
          // Persist to localStorage for future visits
          localStorage.setItem(LS_KEY, JSON.stringify(data));
        }
      } catch {
        // Silently fail — user gets blank form
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [isOpen]);

  // ── Toggle a condition ────────────────────────────────────────────────────
  const toggle = (key: string) =>
    setConditions((prev) => ({ ...prev, [key]: !prev[key] }));

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { country, ...conditions };

      // 1. Save to localStorage immediately (instant, works offline)
      localStorage.setItem(LS_KEY, JSON.stringify(payload));

      // 2. Sync to backend in background (best-effort, non-blocking)
      fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => { /* backend unavailable — localStorage already saved */ });

      setSaved(true);
      onSaved({ exists: true, country, ...conditions } as UserProfile);
      setTimeout(() => {
        onClose();
        setSaved(false);
      }, 1200);
    } catch {
      // Unlikely — only localStorage.setItem can throw here (storage full)
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/40 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* Modal panel */}
      <div className="relative w-full max-w-lg bg-surface rounded-3xl shadow-xl border border-border/10 overflow-hidden animate-in fade-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-border/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-primary">My Health Profile</h2>
              <p className="font-body text-xs text-foreground-muted">Used to personalise date recommendations</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-foreground-muted hover:text-foreground hover:bg-background-alt/60 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex items-center justify-center py-16 text-foreground-muted font-body text-sm">
            Loading your profile…
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="px-6 py-5 flex flex-col gap-6">

            {/* Country */}
            <div className="flex flex-col gap-2">
              <label className="font-body text-xs font-bold uppercase tracking-widest text-accent flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" /> Country
              </label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="font-body text-sm text-foreground bg-background-alt/50 border border-border/20 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
              >
                <option value="">— Select your country —</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {/* Health conditions */}
            <div className="flex flex-col gap-2">
              <p className="font-body text-xs font-bold uppercase tracking-widest text-accent">
                Health Conditions
              </p>
              <p className="font-body text-xs text-foreground-muted -mt-1">
                Select any that apply to you. Your answers are stored locally only.
              </p>
              <div className="flex flex-col gap-2 mt-1">
                {CONDITIONS.map(({ key, label, hint }) => {
                  const active = conditions[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggle(key)}
                      className={`flex items-center gap-3 w-full text-left px-4 py-3 rounded-xl border transition-all duration-150 cursor-pointer ${
                        active
                          ? "border-primary/30 bg-primary/6 text-primary"
                          : "border-border/15 bg-background-alt/30 text-foreground-muted hover:border-primary/20 hover:bg-primary/3"
                      }`}
                    >
                      {/* Toggle pill */}
                      <div
                        className={`w-9 h-5 rounded-full flex-shrink-0 flex items-center transition-colors duration-200 ${
                          active ? "bg-primary justify-end px-0.5" : "bg-border/40 justify-start px-0.5"
                        }`}
                      >
                        <div className="w-4 h-4 rounded-full bg-white shadow-sm" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-body text-sm font-semibold leading-tight">{label}</p>
                        <p className="font-body text-[11px] text-foreground-muted mt-0.5">{hint}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer actions */}
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 btn-secondary py-3 rounded-xl font-body text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || saved}
                className={`flex-1 btn-primary py-3 rounded-xl font-body text-sm flex items-center justify-center gap-2 cursor-pointer ${
                  saved ? "opacity-80" : ""
                }`}
              >
                {saved ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Saved!
                  </>
                ) : saving ? (
                  "Saving…"
                ) : (
                  "Save Profile"
                )}
              </button>
            </div>

          </form>
        )}
      </div>
    </div>
  );
}
