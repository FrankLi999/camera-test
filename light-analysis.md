### How the Lighting & ID Checks Work
* **Region of Interest (ROI) Sampling:** Instead of measuring the whole background, the `analyzeLighting` loop crops the center 50% × 70% of the frame where the subject's face sits, preventing a bright wall or dark shirt from skewing the score.
* **Three Lighting Checks:**
  1. **Average Luminance (`85–205`):** Uses the Rec. 709 perceived brightness formula (`0.2126R + 0.7152G + 0.0722B`) to reject underexposed or washed-out frames.
  2. **Glare / Specular Highlights (`< 8%`):** Counts pixels near pure white (`> 245`) to catch harsh reflections on foreheads or eyeglasses.
  3. **Left-vs-Right Shadow Balance (`< 35` diff):** Compares average brightness between the left and right halves of the face to prevent directional side-shadows, which fail government ID standards.
* **Mirrored Preview, Un-mirrored Output:** The live `<video>` uses `transform: scaleX(-1)` so the user can align themselves naturally, while `handleCapture` draws the raw un-flipped video stream onto the export `<canvas>` so the final photo matches official ID orientation.
* **HTTPS Requirement:** Browsers block `navigator.mediaDevices.getUserMedia` on non-secure origins except `localhost`. When testing on mobile devices over a local IP, run Next.js with HTTPS (`next dev --experimental-https`).
Try without personalization



### ICAO Compliance Rules
* Head‑height ratio: 0.5 – 0.69 of total image height.
* Eye‑line position: Eyes must be positioned between 28% and 38% of the image height.
* Background colour: Must be within a narrow RGB range for off‑white.



### Performance Tips: Edge Caching and WebAssembly
*
Even though the heavy lifting happens in the browser, we still leverage Next.js edge functions to serve static assets (JS bundles, WASM files) from the CDN nearest to the user. This reduces latency to under 100 ms for initial load.

Key performance tricks include:

* Lazy‑loading the MediaPipe WASM module only after the user selects an image.
* Using OffscreenCanvas for image resizing to avoid main‑thread jank.
* Compressing the final JPEG to 300 DPI while preserving visual fidelity.