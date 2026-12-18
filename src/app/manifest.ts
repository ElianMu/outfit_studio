import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VESTIAIRE", short_name: "VESTIAIRE", description: "AI Personal Stylist & Digital Wardrobe",
    start_url: "/", display: "standalone", background_color: "#F8F7F4", theme_color: "#F8F7F4",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
