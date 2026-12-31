/** Enough for a whole screen of a phone. */
const MAX_SIDE = 1200;
const QUALITY = 0.8;

/**
 * A photo of a phone weighs several megabytes: it is made smaller before it leaves, for
 * the slow networks of the fields. Drawn again, it also loses the place where it was
 * taken. Null when the browser cannot read this file.
 */
export async function toSmallJpeg(file: File): Promise<Blob | null> {
  try {
    const picture = await createImageBitmap(file);
    const ratio = Math.min(
      1,
      MAX_SIDE / Math.max(picture.width, picture.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * ratio);
    canvas.height = Math.round(picture.height * ratio);
    const context = canvas.getContext("2d");
    if (!context) return null;
    // What is transparent would turn black.
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    return await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", QUALITY),
    );
  } catch {
    return null;
  }
}
