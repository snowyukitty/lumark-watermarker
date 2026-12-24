/* ============================================================
   Lumark — Sample scenes for the empty state
   Three small pictures painted in code: bright, dark and busy. They
   show how one mark behaves on very different work before the user has
   opened anything.
   ============================================================ */
import type { Pixels } from "./pixels";

const WIDTH = 360;
const HEIGHT = 240;

export type SceneId = "bright" | "dark" | "busy";

type Paint = (c: CanvasRenderingContext2D, random: () => number) => void;

function backdrop(c: CanvasRenderingContext2D, stops: string[]) {
  const gradient = c.createLinearGradient(0, 0, 0, HEIGHT);
  stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
  c.fillStyle = gradient;
  c.fillRect(0, 0, WIDTH, HEIGHT);
}

/** A hill line made of two slow waves. */
function hill(c: CanvasRenderingContext2D, color: string, top: number, swell: number, phase: number) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, HEIGHT);
  for (let x = 0; x <= WIDTH; x += 4) {
    c.lineTo(x, top + Math.sin(x / 58 + phase) * swell + Math.sin(x / 23 + phase * 2) * swell * 0.25);
  }
  c.lineTo(WIDTH, HEIGHT);
  c.fill();
}

const SCENES: Record<SceneId, Paint> = {
  // Snow under a pale morning sky.
  bright: (c) => {
    backdrop(c, ["#cfe0ee", "#f3e9e2", "#fdf6ee"]);
    c.fillStyle = "#fffaf0";
    c.beginPath();
    c.arc(262, 74, 24, 0, Math.PI * 2);
    c.fill();
    hill(c, "#c9d6e4", 128, 20, 0.6);
    hill(c, "#e2eaf2", 160, 15, 2.4);
    hill(c, "#f8fafc", 194, 9, 4.1);
  },
  // A town across the water at night.
  dark: (c, random) => {
    backdrop(c, ["#0b1026", "#1b2146", "#2a2548"]);
    for (let i = 0; i < 46; i++) {
      c.fillStyle = `rgba(255,255,255,${0.2 + random() * 0.6})`;
      c.fillRect(random() * WIDTH, random() * 110, 1.4, 1.4);
    }
    hill(c, "#141936", 142, 13, 1.2);
    c.fillStyle = "#0a0f22";
    c.fillRect(0, 172, WIDTH, HEIGHT);
    for (let i = 0; i < 30; i++) {
      const x = random() * WIDTH;
      const height = 10 + random() * 34;
      c.fillStyle = `hsla(${32 + random() * 18}, 92%, 66%, 0.85)`;
      c.fillRect(x, 160 + random() * 9, 2.4, 2.4);
      const shine = c.createLinearGradient(0, 174, 0, 174 + height);
      shine.addColorStop(0, "rgba(255,196,110,0.34)");
      shine.addColorStop(1, "rgba(255,196,110,0)");
      c.fillStyle = shine;
      c.fillRect(x, 174, 2.4, height);
    }
  },
  // Leaves and petals from edge to edge.
  busy: (c, random) => {
    backdrop(c, ["#39573a", "#24402c"]);
    for (let i = 0; i < 430; i++) {
      const petal = random() > 0.82;
      c.save();
      c.translate(random() * WIDTH, random() * HEIGHT);
      c.rotate(random() * Math.PI);
      c.fillStyle = petal
        ? `hsl(${338 + random() * 26}, 76%, ${66 + random() * 22}%)`
        : `hsl(${84 + random() * 54}, ${32 + random() * 24}%, ${20 + random() * 38}%)`;
      c.beginPath();
      c.ellipse(0, 0, petal ? 7 : 13, petal ? 6 : 4.6, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  },
};

export const SCENE_IDS = Object.keys(SCENES) as SceneId[];

export function paintScene(id: SceneId): Pixels {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  // A fixed sequence, so the scenes look the same at every start.
  let seed = 7;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  SCENES[id](context, random);
  const { data } = context.getImageData(0, 0, WIDTH, HEIGHT);
  return { data: new Uint8Array(data.buffer), width: WIDTH, height: HEIGHT };
}
