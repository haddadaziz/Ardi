import type { QrCode } from "@/lib/public-lots";

/** Pixels: sharp on a label of 10 cm. */
const WIDTH = 1200;

/** Saves the QR code as an image, with the code of the lot written under it. */
export async function downloadQr({ path, size }: QrCode, lotCode: string) {
  // Whole pixels for each square, or their edges are blurred.
  const scale = Math.floor(WIDTH / size);
  const side = scale * size;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side + scale * 4;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "black";
  context.save();
  context.scale(scale, scale);
  context.fill(new Path2D(path));
  context.restore();
  const { fontFamily } = getComputedStyle(document.body);
  context.font = `700 ${scale * 3}px ${fontFamily}`;
  context.textAlign = "center";
  context.fillText(lotCode, side / 2, side + scale);

  const image = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!image) throw new Error("The image could not be made");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(image);
  link.download = `${lotCode}.png`;
  link.click();
  // Later: the browser may still be reading it.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
