import { ImageResponse } from "next/og";
import { SITE_NAME } from "@/lib/site";

export const alt = "CodexIQ: understand a codebase before you change it";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#0a0b09",
          color: "#eef1ea",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 32 }}>
          <svg width="44" height="44" viewBox="0 0 64 64">
            <rect width="64" height="64" rx="16" fill="#59c837" />
            <path
              d="M43 21.5 A16 16 0 1 0 43 42.5"
              fill="none"
              stroke="#0c1c08"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <circle cx="43" cy="21.5" r="5" fill="#0c1c08" />
            <circle cx="43" cy="42.5" r="5" fill="#0c1c08" />
            <circle cx="31" cy="32" r="4.5" fill="#0c1c08" />
          </svg>
          {SITE_NAME}
        </div>
        <div style={{ fontSize: 68, fontWeight: 600, lineHeight: 1.1, maxWidth: 980 }}>
          Understand a codebase before you change it
        </div>
        <div style={{ fontSize: 26, color: "#959d8b" }}>
          Architecture, dependencies, endpoints and cited answers for public GitHub repositories
        </div>
      </div>
    ),
    size,
  );
}
