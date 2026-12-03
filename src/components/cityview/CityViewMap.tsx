"use client";

import { useEffect, useRef, useState } from "react";
import { CAMERAS, ESRI } from "@/lib/esri/config";

type Props = {
  modeId: string;
  scope: "doha" | "qatar";
  apiKey?: string | null;
};

type ArcView = {
  when: () => Promise<unknown>;
  destroy?: () => void;
};

type ArcConstructor = new (args: Record<string, unknown>) => unknown;

declare global {
  interface Window {
    require?: (
      mods: string[],
      cb: (
        WebScene: ArcConstructor,
        SceneView: ArcConstructor,
        esriConfig: { apiKey?: string },
        Camera: ArcConstructor,
      ) => void,
    ) => void;
  }
}

function loadCss(href: string) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load ArcGIS SDK"));
    document.head.appendChild(s);
  });
}

export function CityViewMap({ modeId, scope, apiKey }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Loading map runtime…");
  const [error, setError] = useState<string | null>(null);
  const viewRef = useRef<ArcView | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      if (!host.current) return;
      try {
        loadCss(ESRI.cssUrl);
        await loadScript(ESRI.sdkUrl);
        if (cancelled || !window.require) throw new Error("ArcGIS loader unavailable");

        await new Promise<void>((resolve, reject) => {
          window.require!(
            ["esri/WebScene", "esri/views/SceneView", "esri/config", "esri/Camera"],
            (WebScene, SceneView, esriConfig, Camera) => {
              try {
                if (apiKey) esriConfig.apiKey = apiKey;
                const scene = new WebScene({
                  portalItem: { id: ESRI.defaultWebSceneId },
                });
                const cam = scope === "qatar" ? CAMERAS.qatar : CAMERAS.westbay;
                const view = new SceneView({
                  container: host.current,
                  map: scene,
                  qualityProfile: "high",
                  camera: new Camera({
                    position: {
                      longitude: cam.lon,
                      latitude: cam.lat,
                      z: cam.z,
                    },
                    heading: cam.heading,
                    tilt: cam.tilt,
                  }),
                  ui: { components: ["attribution"] },
                }) as ArcView;
                viewRef.current = view;
                view
                  .when()
                  .then(() => {
                    if (!cancelled) setStatus(`Scene ready · mode ${modeId}`);
                    resolve();
                  })
                  .catch((e: unknown) => reject(e));
              } catch (e) {
                reject(e);
              }
            },
          );
        });
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Map failed to start");
          setStatus("Map unavailable");
        }
      }
    }

    boot();
    return () => {
      cancelled = true;
      try {
        viewRef.current?.destroy?.();
      } catch {
        /* ignore */
      }
      viewRef.current = null;
    };
  }, [apiKey, modeId, scope]);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: "#d7e0d6" }}>
      <div ref={host} style={{ position: "absolute", inset: 0 }} />
      <div
        style={{
          position: "absolute",
          left: 12,
          bottom: 12,
          zIndex: 2,
          background: "rgba(255,255,255,0.92)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: "8px 10px",
          fontSize: 12,
          maxWidth: 360,
        }}
      >
        {error ? <span style={{ color: "var(--danger)" }}>{error}</span> : status}
      </div>
    </div>
  );
}
