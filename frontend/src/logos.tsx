import { siApachespark, siDocker, siFastapi, siPandas, siPostgresql, siPython, siReact, siRedis, siScikitlearn, siTypescript, siVite } from "simple-icons";
import { Radar } from "lucide-react";

type Icon = { title: string; path: string; hex: string };
const ICONS: Record<string, Icon[]> = {
  postgres: [siPostgresql], python: [siPython, siPandas], sklearn: [siScikitlearn], fastapi: [siFastapi], redis: [siRedis],
  react: [siReact, siTypescript], vite: [siVite], spark: [siApachespark], docker: [siDocker],
};

/** Real brand logos (simple-icons, CC0) on a white tile so they read in light and dark themes. */
export function TechLogo({ id }: { id: string }) {
  const icons = ICONS[id];
  return <div className="techlogo">{icons
    ? icons.map(i => <svg key={i.title} viewBox="0 0 24 24" role="img" aria-label={i.title}><title>{i.title}</title><path d={i.path} fill={`#${i.hex}`} /></svg>)
    : <Radar size={22} color="#475569" />}</div>;
}
