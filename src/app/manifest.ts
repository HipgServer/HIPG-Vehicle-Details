import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FleetLog QR - Vehicle Daily Log & Fuel Management",
    short_name: "FleetLog QR",
    description:
      "Mobile-first QR-based vehicle daily log, trip tracking, and fuel management system.",
    start_url: "/",
    display: "standalone",
    background_color: "#0f294a",
    theme_color: "#0f294a",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}

