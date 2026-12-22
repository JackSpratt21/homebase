// Turns what the team says into speech on the device itself, away from the page so it stays smooth.
// Nothing here uses the internet after the files have loaded.
'use strict';

let tts = null,
  busy = false,
  jobs = []; // { id, text, speaker, speed }, oldest first

var Module = {
  locateFile: name => name,
  print: () => {},
  printErr: () => {},
  onAbort: () => postMessage({ failed: true }),
  onRuntimeInitialized() {
    try {
      tts = createOfflineTts(Module, {
        offlineTtsModelConfig: {
          offlineTtsVitsModelConfig: {
            model: './en_GB-vctk-medium.onnx',
            tokens: './tokens.txt',
            noiseScale: 0.5, // how much the tone moves about
            noiseScaleW: 0.6, // how much the pace moves about
            lengthScale: 1.1
          },
          numThreads: 1,
          debug: 0,
          provider: 'cpu'
        },
        maxNumSentences: 1
      });
      // Loads the part that knows how words are said, so the first person isn't slow
      phonemize('Ready', ACCENT).then(
        () => {
          postMessage({ ready: true });
          work();
        },
        () => postMessage({ failed: true })
      );
    } catch (e) {
      postMessage({ failed: true });
    }
  }
};

const ACCENT = 'en-gb-x-rp'; // the one the voices were taught with
// Works out how each bit is said. The commas and full stops are put back after, because
// the voices use them to know when to breathe and when to go up at the end.
async function sounds(text) {
  let out = '';
  for (const bit of text.match(/[,.;:!?]+(?=\s|$)|(?:[^,.;:!?]|[,.;:!?](?!\s|$|[,.;:!?]))+/g) || []) {
    if (/^[,.;:!?]/.test(bit)) out += bit[0] + ' ';
    else if (bit.trim()) out = out.trimEnd() + (out ? ' ' : '') + (await phonemize(bit.trim(), ACCENT)).join(' ');
  }
  return [...out.trim()].map(ch => ch.codePointAt(0));
}

async function work() {
  if (busy || !tts) return;
  busy = true;
  while (jobs.length) {
    const { id, text, speaker, speed } = jobs.shift(),
      from = Date.now();
    try {
      const phonemeCodepoints = [await sounds(text)],
        { samples, sampleRate } = tts.generateWithConfig(text, { sid: speaker, speed, phonemeCodepoints });
      if (!samples.length) throw new Error('No sound');
      postMessage({ id, samples, rate: sampleRate, took: Date.now() - from }, [samples.buffer]);
    } catch (e) {
      postMessage({ id, failed: true });
    }
    await new Promise(r => setTimeout(r)); // lets "forget" in
  }
  busy = false;
}

onmessage = e => {
  if (e.data === 'forget') jobs = [];
  else {
    jobs.push(e.data);
    work();
  }
};

importScripts('phonemes.js', 'speech-api.js', 'speech.js');
