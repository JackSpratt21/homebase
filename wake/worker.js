// Listens for "Hey Homebase" on the device itself, away from the page so the page stays smooth.
// Sound comes in as 16 kHz pieces, is checked and is thrown away. Nothing here uses the internet
// after the files have loaded.
'use strict';

const FILE = '-epoch-12-avg-2-chunk-16-left-64.onnx';
// How the small model tends to hear the phrase, in its own word pieces. It often misses the H.
const PHRASES = [
  '▁HE Y ▁HOME B AS E',
  '▁HE Y ▁HOME ▁BA SE',
  '▁A ▁HOME ▁BA SE',
  '▁PA Y ▁HOME ▁BA SE',
  '▁THEY ▁HOME ▁BA SE',
  '▁THEY ▁HOME B AS E',
  '▁A ▁HU M ▁BA SE',
  '▁HE Y ▁HU M ▁BA SE',
  '▁THEY ▁HU M B AS E',
  '▁HER ▁HOME B US',
  '▁A ▁HOME B US',
  '▁HE Y ▁HOME B US',
  '▁THEY ▁HOME B US',
  '▁I ▁HO M B AS E',
  '▁THEY ▁HO M B AS E',
  '▁A ▁HO LE ▁BA SE',
  '▁HE ▁HOME ▁BA SE',
  '▁DAY ▁HOME ▁BA SE',
  '▁K ▁HOME ▁BA SE',
  '▁E H ▁HOME ▁BA SE',
  '▁HA Y ▁HOME ▁BA SE',
  '▁A ▁HU M B AS E'
].join('\n');

let spotter = null,
  stream = null;

var Module = {
  locateFile: name => name,
  print: () => {},
  printErr: () => {},
  onAbort: () => postMessage({ failed: true }),
  onRuntimeInitialized() {
    try {
      spotter = createKws(Module, {
        featConfig: { samplingRate: 16000, featureDim: 80 },
        modelConfig: {
          transducer: { encoder: './encoder' + FILE, decoder: './decoder' + FILE, joiner: './joiner' + FILE },
          tokens: './tokens.txt',
          provider: 'cpu',
          numThreads: 1,
          debug: 0
        },
        maxActivePaths: 4,
        numTrailingBlanks: 1,
        keywordsScore: 3, // higher hears it more often
        keywordsThreshold: 0.05, // lower hears it more often, but by mistake more often too
        keywords: PHRASES
      });
      stream = spotter.createStream();
      postMessage({ ready: true });
    } catch (e) {
      postMessage({ failed: true });
    }
  }
};

onmessage = e => {
  if (!stream) return;
  if (e.data === 'fresh') {
    // Forget what came before, so old sound can't count towards the phrase
    stream.free();
    stream = spotter.createStream();
    return;
  }
  stream.acceptWaveform(16000, e.data);
  while (spotter.isReady(stream)) {
    spotter.decode(stream);
    if (spotter.getResult(stream).keyword) {
      spotter.reset(stream);
      postMessage({ heard: true });
    }
  }
};

importScripts('spotter-api.js', 'spotter.js');
