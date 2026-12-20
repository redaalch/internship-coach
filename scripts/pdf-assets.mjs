// Serve worker code and language packs from this deployment, including on a cold load.
import { cpSync, mkdirSync } from "node:fs";

const out = "public/pdf-assets";
mkdirSync(out, { recursive: true });
const copy = (source, name) => cpSync("node_modules/" + source, out + "/" + name, { recursive: true });
copy("pdfjs-dist/build/pdf.worker.min.mjs", "pdf.worker.min.mjs");
for (const name of ["standard_fonts", "wasm", "cmaps"]) copy("pdfjs-dist/" + name, name);
copy("tesseract.js/dist/worker.min.js", "worker.min.js");
copy("tesseract.js/dist/worker.min.js.LICENSE.txt", "worker.min.js.LICENSE.txt");
copy("tesseract.js-core/LICENSE", "LICENSE-Tesseract.txt");
copy("pdfjs-dist/LICENSE", "LICENSE-PDFjs.txt");
for (const variant of ["", "-simd", "-relaxedsimd"]) {
  const name = "tesseract-core" + variant + "-lstm.wasm.js";
  copy("tesseract.js-core/" + name, name);
}
for (const language of ["eng", "fra"]) {
  const name = language + ".traineddata.gz";
  copy("@tesseract.js-data/" + language + "/4.0.0_best_int/" + name, name);
}
