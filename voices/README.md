# The team's voices

These let everyone on the AI team speak with their own voice on the device, with no key, no cost and no daily limit. About 38 MB, downloaded the first time you ring them. `worker.js` is mine. The rest:

- `speech.js`, `speech.wasm` and `speech-api.js`: [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0.4 (Apache 2.0, see LICENSE.txt), built for the browser from `build-wasm-simd-tts.sh` with emscripten 4.0.23, and memory starting at 64 MB instead of 512 MB so an old iPad can run it.
- `speech.data`: the [Piper](https://github.com/rhasspy/piper) voice `en_GB-vctk-medium`, the int8 version from sherpa-onnx's [tts-models](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models). It has 109 speakers, taught from the [VCTK corpus](https://datashare.ed.ac.uk/handle/10283/3443) by the University of Edinburgh (CC BY 4.0).
- `phonemes.js`: [phonemizer.js](https://github.com/xenova/phonemizer.js) 1.2.1 (Apache 2.0), which works out how words are said. It contains [eSpeak NG](https://github.com/espeak-ng/espeak-ng), which is GPL 3.
- `hello.mp3` and `hello-again.mp3`: Gemma's hello, recorded with speaker 48 from the same voices, so a call starts at once. The words are `HELLO` and `HELLO_AGAIN` in `call.js`.

`sw.js` keeps all of these after the first download and doesn't ask for them again. If one changes, change the number in `VOICES` there.

Who has which voice is in `CAST` in `call.js`.
