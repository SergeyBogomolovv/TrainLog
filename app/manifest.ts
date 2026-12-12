import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TrainLog — дневник тренировок",
    short_name: "TrainLog",
    description: "Дневник силовых тренировок, прогресса и питания",
    id: "/",
    scope: "/",
    start_url: "/",
    display: "standalone",
    lang: "ru",
    theme_color: "#101113",
    background_color: "#101113",
    icons: [192, 512].map((size) => ({
      src: "/icon-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    })),
  };
}
