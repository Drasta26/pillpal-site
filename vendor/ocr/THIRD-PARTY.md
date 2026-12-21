# Local OCR dependencies

All runtime OCR assets are served from this app's origin; no remote OCR API is used.

- Tesseract.js 7.0.0, Apache-2.0: https://github.com/naptha/tesseract.js
- Tesseract.js-core (LSTM WASM builds), Apache-2.0: https://github.com/naptha/tesseract.js-core
- English trained data, Tesseract tessdata_fast distribution, Apache-2.0: https://github.com/tesseract-ocr/tessdata_fast

License files accompany the script and core. English language data is copied from the runtime's Tesseract installation and gzip-compressed. The fictional sample label was created for this app and contains no patient data.
