import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** iOS home-screen icon. Same mark as app/icon.svg. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <svg width="180" height="180" viewBox="0 0 64 64">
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
    ),
    { ...size },
  );
}
