## Mediapipe sample app

https://github.com/google-ai-edge/mediapipe-samples-web

## CPU mode

### iPhone 8

- load handlandmarker and facelandmarker models: 7 - 9 seconds

- It took another 9 - 11 seconds (5 for face landmarker, 4 seconds for hand landmarker) for google mediapipe to be ready to run

- time to execute a simple hand detection and face detection with face expression metrics 0.12 - 0.20 ms ( first cycle 9.66ms )

### iphone 12:


- load handlandmarker and facelandmarker models: 1 - 2 seconds

- It took less than about 1 seconds for google mediapipe to be ready to run

- time to execute a simple hand detection and face detection with face expression metrics - 0.05 - 0.10 ms (first cycle 0.86ms)

## GPU mode

### iPhone 8

- load handlandmarker and facelandmarker models: 9 seconds

- ended up with "Can't open this page error"

### iphone 12:


- load handlandmarker and facelandmarker models: 1 - 2 seconds

- It took less than 28-30 seconds  ( face landmarker 18sec, hand landmarker 12 sec)for google mediapipe to be ready to run (handle landmarker tooks longer)

- time to execute a simple hand detection and face detection with face expression metrics - 0.04 - 0.10 ms (first cycle 28-32ms)


## Why it take a web app 20-30 seconds to load google mediapipe facelandmarker and handlandmarker 

### WebGL Shader Compilation Bottleneck
- GPU initialization overhead. Unlike native iOS apps that use Apple's Metal framework directly, MediaPipe Web (@mediapipe/tasks-vision) uses WebGL to run models on the GPU. When you initialize delegate: "GPU", the browser has to translate and compile every neural network layer into GLSL shaders via Apple’s WebGL-to-Metal translation layer (ANGLE).
- Two heavy pipelines at once. FaceLandmarker (which bundles a face detector, landmark mesh, and optional blendshape models) and HandLandmarker (palm detector + hand skeleton models) contain multiple sub-models. Initializing both simultaneously forces Safari to compile hundreds of shader programs back-to-back on an older A14 Bionic chip, easily locking up the main thread for 20+ seconds.

### WASM Overhead

### delegate to "CPU" mode.

## Test 1 - fundamental

    start with "/" -> "/photo-permission/use-camera" -> "/photo-permission/use-camera2" -> "/"

## Test 2 - mobx

use <i>mobx</i> store keep track Google mediapipe status

    start with "/mobx" -> "/mobx/use-camera" -> "/mobx/use-camera2" -> "/mobx"

## Test 3 - zustand

use <i>zustand</i> store keep track Google mediapipe status

    start with "/zustand" -> "/zustand/use-camera" -> "/zustand/use-camera2" -> "/zustand"

## Test 3 - React context

use <i>React context</i> store keep track Google mediapipe status

    start with "/context-provider" -> "/context-provider/use-camera" -> "/context-provider/use-camera2" -> "/context-provider"

## Notes

- stop camera

  <i>stopCamera</i> at "Next" button event handler instead of via useEffect return function.

- Firefox url to test Camera - getUserMedia

  [gUM Test Page](https://mozilla.github.io/webrtc-landing/gum_test.html)


## UI

nextjs sample code, photo capture from browser camera, video element can be zoom out, there is fixed size round rectangle frame overlay over the video element, the overlay frame size does not change when video element zooms out, no tailwind, camera in mirror mode, zoom out slider is inside the overlay area under the rectange frame, there is a next button at the side of capture button, zoom lable and zoom slider in one line, inside the rectangle frame, there is a crossed dotted veritical and horizontal line cross at the center, it process videoframe every 400ms, is no error, frame border and instructions are in green, otherwise in red. run well on both mobile and desktop browsers, verticallu scrollable