// Barcode scanning with the phone camera: native BarcodeDetector where available, ZXing elsewhere (iPhone).
import { on, $, sheet, toast } from './ui.js';

let stopFn = null;

function loadZXing() {
  if (window.ZXing) return Promise.resolve(window.ZXing);
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/zxing.min.js';
    s.onload = () => res(window.ZXing);
    s.onerror = () => rej(new Error('The barcode reader failed to load.'));
    document.head.appendChild(s);
  });
}

export function openScanner(onCode) {
  sheet('Scan a barcode', `<video class="scan-video" id="scanVid" playsinline muted></video>
    <p class="hint" id="scanMsg">Point the camera at the barcode on the package.</p>
    <form class="quick" data-manual onsubmit="return false"><input type="text" inputmode="numeric" id="scanManual" placeholder="Or type the numbers under the barcode" aria-label="Barcode number"><button class="btn" data-act="scan-manual">Look up</button></form>`, { focus: false, onClose: stop });
  let done = false;
  const finish = (code) => { if (done) return; done = true; stop(); onCode(code); };
  on('scan-manual', () => { const v = $('#scanManual').value.replace(/\D/g, ''); if (v.length >= 8) finish(v); else toast('Barcodes are usually 12 or 13 digits.'); });
  start(finish).catch((e) => { const m = $('#scanMsg'); if (m) m.textContent = `${e.message} You can type the number instead.`; });
}

async function start(finish) {
  const video = $('#scanVid');
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use the camera here.");
  if ('BarcodeDetector' in window) {
    let det;
    try { det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] }); } catch (e) { det = null; }
    if (det) {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream;
      await video.play();
      let alive = true;
      stopFn = () => { alive = false; stream.getTracks().forEach((t) => t.stop()); };
      const tick = async () => {
        if (!alive) return;
        try { const codes = await det.detect(video); if (codes.length) { finish(codes[0].rawValue); return; } } catch (e) { /* keep trying */ }
        setTimeout(tick, 250);
      };
      tick();
      return;
    }
  }
  const ZX = await loadZXing();
  const reader = new ZX.BrowserMultiFormatReader();
  stopFn = () => { try { reader.reset(); } catch (e) { /* ignore */ } };
  await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (res) => { if (res) finish(res.getText()); });
}

function stop() { if (stopFn) { const f = stopFn; stopFn = null; f(); } }
export { stop as stopScanner };
