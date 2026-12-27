import type { Size } from "@/lib/transforms/basic";

// The crop box while it's being dragged or typed, in whole pixels of the version. Every
// function returns a box that lies inside the image.
export type Box = { x: number; y: number; width: number; height: number };
export type Corner = "nw" | "ne" | "sw" | "se";

const clamp = (value: number, min: number, max: number) =>
  Math.round(Math.min(Math.max(value, min), max));

export const moveBox = (box: Box, dx: number, dy: number, size: Size): Box => ({
  ...box,
  x: clamp(box.x + dx, 0, size.width - box.width),
  y: clamp(box.y + dy, 0, size.height - box.height),
});

// Drags one corner by dx and dy; the opposite corner stays where it is. `ratio` is width
// divided by height, or null for any shape.
export const resizeBox = (
  box: Box,
  corner: Corner,
  dx: number,
  dy: number,
  size: Size,
  ratio: number | null,
): Box => {
  const fromRight = corner.endsWith("w");
  const fromBottom = corner.startsWith("n");
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const maxWidth = fromRight ? right : size.width - box.x;
  const maxHeight = fromBottom ? bottom : size.height - box.y;

  let width = clamp(box.width + (fromRight ? -dx : dx), 1, maxWidth);
  let height = clamp(box.height + (fromBottom ? -dy : dy), 1, maxHeight);
  if (ratio) {
    const wanted = Math.min(Math.max(width, height * ratio), maxWidth, maxHeight * ratio);
    width = clamp(wanted, 1, maxWidth);
    height = clamp(wanted / ratio, 1, maxHeight);
  }
  return {
    x: fromRight ? right - width : box.x,
    y: fromBottom ? bottom - height : box.y,
    width,
    height,
  };
};

// The largest box of this shape, in the middle.
export const largestBox = (size: Size, ratio: number): Box => {
  const width = clamp(Math.min(size.width, size.height * ratio), 1, size.width);
  const height = clamp(width / ratio, 1, size.height);
  return {
    x: Math.floor((size.width - width) / 2),
    y: Math.floor((size.height - height) / 2),
    width,
    height,
  };
};

// Where the box starts: a little inside the edges.
export const startBox = (size: Size): Box => {
  const width = clamp(size.width * 0.8, 1, size.width);
  const height = clamp(size.height * 0.8, 1, size.height);
  return {
    x: Math.floor((size.width - width) / 2),
    y: Math.floor((size.height - height) / 2),
    width,
    height,
  };
};
