// Paints grey boxes over identifying text in an evidence shot (project names, machine names, paths).
// Usage: node mask.mjs <file> <x,y,w,h> [<x,y,w,h> ...]
import sharp from "sharp";

const [file, ...boxes] = process.argv.slice(2);
const rects = boxes.map((box) => box.split(",").map(Number));
const overlays = rects.map(([x, y, width, height]) => ({
  input: {
    create: {
      width,
      height,
      channels: 4,
      background: { r: 183, g: 183, b: 183, alpha: 1 },
    },
  },
  left: x,
  top: y,
}));
await sharp(file).composite(overlays).toBuffer().then((buffer) => sharp(buffer).toFile(`${file}`));
console.log(`masked ${rects.length} area(s) in ${file}`);
