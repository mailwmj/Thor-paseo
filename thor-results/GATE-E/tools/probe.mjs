// Prints the row-by-row colour of one column, so a frame edge is a fact rather than an eyeball.
import sharp from "sharp";

const [file, x, from, to] = process.argv.slice(2);
const image = sharp(file);
const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
const channels = info.channels;
const col = Number(x);
const rowOf = (y) => {
  const i = (y * info.width + col) * channels;
  return `#${[data[i], data[i + 1], data[i + 2]].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};
let last = null;
for (let y = Number(from); y < Number(to); y += 1) {
  const value = rowOf(y);
  if (value !== last) {
    console.log(`${y} ${value}`);
    last = value;
  }
}
