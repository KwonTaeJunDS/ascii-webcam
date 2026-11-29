# Local assets

`npm run setup:assets` downloads the official model release **1** from Google MediaPipe's model bucket and DotGothic16 Regular from Google Fonts, validates file headers and minimum size, and writes `assets-manifest.json` with source URLs, bytes, SHA-256 hashes and licenses. Model files use Apache 2.0; the font uses SIL OFL 1.1. License texts are included in `models/LICENSE.txt`, `mediapipe/LICENSE.txt`, and `fonts/OFL.txt`.

| File | Model |
| --- | --- |
| selfie_segmenter.tflite | ImageSegmenter, float16, release 1 |
| efficientdet_lite0.tflite | ObjectDetector, float16, release 1 |
| gesture_recognizer.task | GestureRecognizer, float16, release 1 |
| blaze_face_short_range.tflite | FaceDetector, float16, release 1 |

WASM comes from the installed, pinned `@mediapipe/tasks-vision@0.10.32`, never a runtime CDN. A single classic Worker bootstrap dynamically imports the app's worker entry, preserving the package's original `importScripts` loader and script context. Inference and WASM binaries remain identical between the direct and Worker routes.

The downloaded selfie model embeds a single `selfie` foreground label. Runtime code reads model labels to select the foreground channel and fails visibly if a compatible label is absent. Confidence masks are copied inside the callback before closing native resources. No model files or frames are fetched or transmitted to remote services while the app is running.
