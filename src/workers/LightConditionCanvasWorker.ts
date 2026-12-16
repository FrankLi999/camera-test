export interface LightingResult {
  status: 'too-dark' | 'too-bright' | 'uneven' | 'good';
  message: string;
  avgBrightness: number; // 0 - 255
  leftRightDiff: number; // 0 - 255
}

let offscreen: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;

self.onmessage = (event: MessageEvent<{ bitmap: ImageBitmap }>) => {
  const { bitmap } = event.data;

  // Downscale for fast pixel analysis (e.g., 160x120 is plenty for lighting)
  const width = 160;
  const height = 120;

  if (!offscreen) {
    offscreen = new OffscreenCanvas(width, height);
    ctx = offscreen.getContext('2d', { willReadFrequently: true });
  }

  if (!ctx) {
    bitmap.close();
    return;
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close(); // Free memory immediately

  const { data } = ctx.getImageData(0, 0, width, height);

  let totalLuma = 0;
  let leftLuma = 0;
  let rightLuma = 0;
  let blownOutPixels = 0;

  const totalPixels = width * height;
  const halfPixels = totalPixels / 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      // Rec. 709 perceived luminance
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      totalLuma += luma;

      if (luma > 245) blownOutPixels++;

      if (x < width / 2) {
        leftLuma += luma;
      } else {
        rightLuma += luma;
      }
    }
  }

  const avgBrightness = totalLuma / totalPixels;
  const leftAvg = leftLuma / halfPixels;
  const rightAvg = rightLuma / halfPixels;
  const leftRightDiff = Math.abs(leftAvg - rightAvg);
  const blownOutRatio = blownOutPixels / totalPixels;

  let status: LightingResult['status'] = 'good';
  let message = 'Lighting looks even and clear for a passport photo.';

  if (avgBrightness < 85) {
    status = 'too-dark';
    message = 'Too dark. Move toward a light source or turn on room lights.';
  } else if (avgBrightness > 210 || blownOutRatio > 0.15) {
    status = 'too-bright';
    message = 'Overexposed. Avoid harsh direct light or glare.';
  } else if (leftRightDiff > 28) {
    status = 'uneven';
    message = 'Uneven lighting detected. Face the light directly to remove side shadows.';
  }

  const result: LightingResult = {
    status,
    message,
    avgBrightness: Math.round(avgBrightness),
    leftRightDiff: Math.round(leftRightDiff),
  };

  self.postMessage(result);
};
