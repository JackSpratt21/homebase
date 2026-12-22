# The "Hey Homebase" listener

`worker.js` is mine. The rest is [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0.4 (Apache 2.0, see LICENSE.txt), built for the browser from `build-wasm-simd-kws.sh` with emscripten 4.0.23, and memory starting at 64 MB instead of 512 MB so an old iPad can run it.

`spotter.data` holds the small speech model `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01` (int8 files, Apache 2.0).
