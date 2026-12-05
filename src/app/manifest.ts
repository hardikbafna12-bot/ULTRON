import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ULTRON — Personal AI Assistant",
    short_name: "ULTRON",
    description:
      "Voice-first personal AI assistant with Gemini 2.5 Flash, ElevenLabs TTS, Memory, Meeting Mode, Morning Brief, YouTube & Calendar.",
    start_url: "/",
    display: "standalone",
    background_color: "#040507",
    theme_color: "#ff3046",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
