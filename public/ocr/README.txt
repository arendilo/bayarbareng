BayarBareng on-device OCR assets

These files are served locally so receipt photos never need to leave the browser.
The OCR engine is loaded only when a visitor chooses a receipt photo.

worker.min.js: tesseract.js 7.0.0 (Apache-2.0; see accompanying license file)
tesseract-core-lstm.wasm.js: tesseract.js-core 7.0.0 (see CORE-LICENSE)
eng.traineddata.gz: @tesseract.js-data/eng 1.0.0, 4.0.0_best_int
  Tesseract English/Latin-script trained data, Apache-2.0.
  Source: https://github.com/tesseract-ocr/tessdata_best

The English/Latin-script model reads Indonesian menu names and IDR numbers.
The application parses candidate item rows and requires a review before import.
