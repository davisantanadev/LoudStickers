// Conversão local no navegador: vídeo, GIF/WebP/APNG ou imagem + áudio -> sticker WebP + áudio Ogg/Opus.
// 100% client-side: usa <video>, ImageDecoder, OffscreenCanvas (WebP), WebAudio e WebCodecs (Opus).
(() => {
  const LS = (window.LoudStickers = window.LoudStickers || {});
  const log = (lvl, ev, data) => (LS.log ? LS.log(lvl, ev, data) : console.log(ev, data));
  const T = (k, vars) => (LS.t ? LS.t(k, vars) : k);

  const SIDE = 512;
  const MAX_CLIP_SECONDS = 10;
  const MAX_STICKER_BYTES = 1_000_000;
  const SAFE_BYTES = 900_000;
  const MAX_AUDIO_BYTES = 1_000_000;
  const SAMPLE_RATE = 48000;
  const CAPTURE_MEM_BYTES = 320e6;
  const SIDES = [512, 448, 384, 320, 256, 224, 192, 160, 128, 96, 64];
  const FPS_LIST = [30, 25, 20, 15, 12, 10, 8, 6, 5];
  const MAX_REC_FPS = 25;
  const Q_MIN = 0.15;
  const Q_BY_SIDE = {
    512: 0.75, 448: 0.7, 384: 0.65, 320: 0.6, 256: 0.55,
    224: 0.55, 192: 0.5, 160: 0.5, 128: 0.45, 96: 0.45, 64: 0.4,
  };

  const FPS_SCORE = { 30: 101, 25: 100.5, 20: 100, 15: 80, 12: 55, 10: 40, 8: 25, 6: 12, 5: 5 };
  function score(side, fps) {
    return (FPS_SCORE[fps] || 0) + (40 * side) / 512 - (side < 192 ? (192 - side) / 3 : 0);
  }

  function captureFpsFor(dur) {
    return dur <= 4 ? 25 : dur <= 10 ? 20 : dur <= 20 ? 15 : 12;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const te = new TextEncoder();

  function checkAbort(signal) {
    if (signal && signal.aborted) {
      throw new DOMException("Cancelado pelo usuário", "AbortError");
    }
  }

  // ---------------------------------------------------------------- vídeo
  function loadVideo(file) {
    return new Promise((resolve, reject) => {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      const url = URL.createObjectURL(file);
      const timer = setTimeout(() => reject(new Error(T("conv.videoTimeout"))), 30000);

      v.onloadeddata = async () => {
        clearTimeout(timer);
        v._fsOffset = Number.isFinite(v.currentTime) ? v.currentTime : 0;
        if (v.readyState < 4) {
          await new Promise((r) => {
            const t = setTimeout(r, 5000);
            v.addEventListener("canplaythrough", () => { clearTimeout(t); r(); }, { once: true });
          });
        }
        const seekWait = (t) =>
          new Promise((r) => {
            const to = setTimeout(r, 3000);
            v.addEventListener("seeked", () => { clearTimeout(to); r(); }, { once: true });
            v.currentTime = t;
          });
        const initialDuration = v.duration;
        for (let i = 0; i < 8 && Number.isFinite(v.duration); i++) {
          const d = v.duration;
          await seekWait(Math.max(0, d - 0.01));
          await sleep(40);
          if (!(v.duration > d + 0.01)) break;
        }
        await seekWait(v._fsOffset);
        if (v.duration !== initialDuration) {
          log("info", "video:duracao-corregida", {
            inicial: initialDuration,
            final: v.duration,
            desfase: v._fsOffset,
          });
        }
        resolve(v);
      };

      v.onerror = () => {
        clearTimeout(timer);
        const e = v.error;
        reject(
          new Error(
            e
              ? T("conv.videoReadErrDetail", { code: e.code, msg: e.message || T("conv.unsupportedFormat") })
              : T("conv.videoReadErr")
          )
        );
      };
      v.src = url;
      v._fsUrl = url;
    });
  }

  function seek(v, t) {
    return new Promise((resolve, reject) => {
      if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) return resolve();
      const timer = setTimeout(() => {
        v.removeEventListener("seeked", done);
        reject(new Error(T("conv.seekTimeout", { sec: t.toFixed(2) })));
      }, 8000);
      function done() {
        clearTimeout(timer);
        resolve();
      }
      v.addEventListener("seeked", done, { once: true });
      v.currentTime = t;
    });
  }

  const srcW = (s) => s.videoWidth || s.displayWidth || s.width;
  const srcH = (s) => s.videoHeight || s.displayHeight || s.height;

  function drawFrame(ctx, v, mode, side, crop) {
    const vw = srcW(v), vh = srcH(v);
    const sx = crop ? Math.max(0, crop.x * vw) : 0;
    const sy = crop ? Math.max(0, crop.y * vh) : 0;
    const sw = crop ? Math.max(1, Math.min(vw - sx, crop.w * vw)) : vw;
    const sh = crop ? Math.max(1, Math.min(vh - sy, crop.h * vh)) : vh;
    ctx.clearRect(0, 0, side, side);
    if (mode === "enquadrar") {
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, side, side);
      return;
    }
    const s = mode === "recortar" ? Math.max(side / sw, side / sh) : Math.min(side / sw, side / sh);
    const w = sw * s, h = sh * s;
    ctx.drawImage(v, sx, sy, sw, sh, (side - w) / 2, (side - h) / 2, w, h);
  }

  async function probeVideo(file) {
    const v = await loadVideo(file);
    try {
      const offset = v._fsOffset || 0;
      return { duration: v.duration - offset, offset, width: v.videoWidth, height: v.videoHeight };
    } finally {
      URL.revokeObjectURL(v._fsUrl);
    }
  }

  function makeSnapper(side, mode, crop) {
    const canvas = new OffscreenCanvas(side, side);
    const ctx = canvas.getContext("2d");
    const fpCanvas = new OffscreenCanvas(32, 32);
    const fpCtx = fpCanvas.getContext("2d", { willReadFrequently: true });
    return (v) => {
      drawFrame(ctx, v, mode, side, crop);
      fpCtx.clearRect(0, 0, 32, 32);
      fpCtx.drawImage(canvas, 0, 0, 32, 32);
      const fp = fpCtx.getImageData(0, 0, 32, 32).data;
      return { bmpPromise: createImageBitmap(canvas), fp, used: false };
    };
  }

  function captureByPlayback(v, t0, dur, fps, side, mode, onProgress, signal, crop) {
    return new Promise((resolve, reject) => {
      if (typeof v.requestVideoFrameCallback !== "function") {
        return reject(new Error(T("conv.noRvfc")));
      }
      const n = Math.max(1, Math.round(dur * fps));
      const times = Array.from({ length: n }, (_, k) => t0 + (k + 0.5) / fps);
      const tEnd = t0 + dur;
      const slots = new Array(n);
      const snap = makeSnapper(side, mode, crop);
      let next = 0, last = null, pendingFirst = 0, done = false, presented = 0;

      v.style.cssText =
        "position:fixed;right:0;bottom:0;width:4px;height:4px;opacity:0.01;pointer-events:none;z-index:-1";
      document.body.appendChild(v);
      let watchdog = setTimeout(() => finish(new Error(T("conv.playbackNoFrames"))), 4000);

      const finish = (err) => {
        if (done) return;
        done = true;
        clearTimeout(watchdog);
        v.pause();
        v.remove();
        if (err) {
          for (const s of new Set(slots.filter(Boolean).concat(last ? [last] : []))) {
            s.bmpPromise.then((b) => b.close());
          }
          return reject(err);
        }
        while (next < n && last) slots[next++] = last;
        if (last) last.used = true;
        resolve({ slots, presented });
      };

      const cb = (now, meta) => {
        if (done) return;
        if (signal && signal.aborted) {
          return finish(new DOMException("Cancelado pelo usuário", "AbortError"));
        }
        clearTimeout(watchdog);
        watchdog = setTimeout(() => finish(new Error(T("conv.playbackStopped"))), 4000);
        presented++;
        const mt = meta.mediaTime;
        while (next < n && times[next] < mt - 1e-4) {
          if (last) {
            slots[next++] = last;
            last.used = true;
          } else {
            pendingFirst++;
            next++;
          }
        }
        if (last && !last.used) last.bmpPromise.then((b) => b.close());
        last = snap(v);
        if (pendingFirst) {
          for (let i = 0; i < pendingFirst; i++) slots[i] = last;
          last.used = true;
          pendingFirst = 0;
        }
        if (onProgress && presented % 10 === 0) {
          onProgress(T("conv.readingFrames", { cur: next, total: n }), next / n);
        }
        if (next >= n || mt >= tEnd || v.ended) return finish();
        v.requestVideoFrameCallback(cb);
      };

      v.addEventListener("ended", () => finish(), { once: true });
      seek(v, t0)
        .then(() => {
          v.requestVideoFrameCallback(cb);
          v.playbackRate = 1;
          return v.play();
        })
        .catch((e) => finish(e));
    });
  }

  async function captureBySeeking(v, t0, dur, fps, side, mode, onProgress, signal, crop) {
    const n = Math.max(1, Math.round(dur * fps));
    const snap = makeSnapper(side, mode, crop);
    const maxT = Math.max(0, v.duration - 0.001);
    const slots = [];
    for (let i = 0; i < n; i++) {
      checkAbort(signal);
      await seek(v, Math.min(t0 + (i + 0.5) / fps, maxT));
      const s = snap(v);
      s.used = true;
      slots.push(s);
      if (onProgress && (i % 5 === 0 || i === n - 1)) {
        onProgress(T("conv.readingFrames", { cur: i + 1, total: n }), (i + 1) / n);
      }
    }
    return { slots, presented: n };
  }

  async function captureFrames(file, start, dur, fps, side, mode, onProgress, signal, method = "saltos", crop = null) {
    const t0 = performance.now();
    let v = await loadVideo(file);
    try {
      if (!v.videoWidth || !v.videoHeight) throw new Error(T("conv.noVideoImage"));
      const offset = v._fsOffset || 0;
      const methods = method === "reproduccion" ? ["reproduccion", "saltos"] : ["saltos", "reproduccion"];
      let res, metodo;
      for (let i = 0; i < methods.length; i++) {
        metodo = methods[i];
        try {
          res =
            metodo === "saltos"
              ? await captureBySeeking(v, offset + start, dur, fps, side, mode, onProgress, signal, crop)
              : await captureByPlayback(v, offset + start, dur, fps, side, mode, onProgress, signal, crop);
          break;
        } catch (e) {
          if ((e && e.name === "AbortError") || i === methods.length - 1) throw e;
          log("info", "video:captura-fallback", { fallo: metodo, motivo: String((e && e.message) || e) });
          URL.revokeObjectURL(v._fsUrl);
          v = await loadVideo(file);
        }
      }
      const frames = [];
      const cache = new Map();
      for (const s of res.slots) {
        if (!cache.has(s)) cache.set(s, { bmp: await s.bmpPromise, fp: s.fp });
        frames.push(cache.get(s));
      }
      let unique = 0;
      for (let i = 0; i < frames.length; i++) {
        if (i === 0 || !sameBytes(frames[i].fp, frames[i - 1].fp)) unique++;
      }
      log("info", "video:quadros", {
        metodo,
        quadros: frames.length,
        distintos: unique,
        mostrados: res.presented,
        fpsCaptura: fps,
        ladoCaptura: side,
        ms: Math.round(performance.now() - t0),
        largura: v.videoWidth,
        altura: v.videoHeight,
        duracaoVideo: v.duration,
        desfase: offset,
      });
      return frames;
    } finally {
      URL.revokeObjectURL(v._fsUrl);
      v.removeAttribute("src");
      v.load();
    }
  }

  // ---------------------------------------------------------------- GIF e imagens
  const animCache = new WeakMap();

  function isAnimationFile(file) {
    return /^image\/(gif|webp|png|apng)$/i.test(file.type || "") || /\.(gif|webp|png|apng)$/i.test(file.name || "");
  }

  function imageType(file) {
    if (file.type && file.type.startsWith("image/")) return file.type;
    const ext = (file.name || "").split(".").pop().toLowerCase();
    return {
      gif: "image/gif",
      webp: "image/webp",
      png: "image/png",
      apng: "image/apng",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
    }[ext] || "image/gif";
  }

  async function openDecoder(file) {
    if (typeof ImageDecoder === "undefined") throw new Error(T("conv.noImageDecoder"));
    const type = imageType(file);
    if (!(await ImageDecoder.isTypeSupported(type))) throw new Error(T("conv.unsupportedImg", { type }));
    const dec = new ImageDecoder({ data: await file.arrayBuffer(), type });
    await dec.completed;
    await dec.tracks.ready;
    return dec;
  }

  async function probeAnimation(file) {
    if (animCache.has(file)) return animCache.get(file);
    const dec = await openDecoder(file);
    try {
      const track = dec.tracks.selectedTrack;
      const n = track ? track.frameCount : 1;
      const durs = [];
      let width = 0, height = 0;
      for (let i = 0; i < n; i++) {
        const { image } = await dec.decode({ frameIndex: i });
        if (!i) {
          width = image.displayWidth;
          height = image.displayHeight;
        }
        const ms = image.duration != null ? image.duration / 1000 : 0;
        durs.push(ms > 10 ? ms : 100);
        image.close();
      }
      const info = {
        frames: n,
        durs,
        duration: n > 1 ? durs.reduce((a, b) => a + b, 0) / 1000 : 0,
        width,
        height,
        animated: n > 1,
      };
      animCache.set(file, info);
      return info;
    } finally {
      dec.close();
    }
  }

  async function captureAnimation(file, dur, fps, side, mode, onProgress, signal) {
    const t0 = performance.now();
    const info = await probeAnimation(file);
    const ends = [];
    let acc = 0;
    for (const d of info.durs) {
      acc += d;
      ends.push(acc);
    }
    const total = acc || 1;
    const n = Math.max(1, Math.round(dur * fps));
    const want = [];
    for (let i = 0; i < n; i++) {
      const t = (((i + 0.5) * 1000) / fps) % total;
      let k = 0;
      while (k < ends.length - 1 && ends[k] <= t) k++;
      want.push(k);
    }
    const needed = [...new Set(want)].sort((a, b) => a - b);
    const snap = makeSnapper(side, mode);
    const byIndex = new Map();
    const dec = await openDecoder(file);
    try {
      for (let j = 0; j < needed.length; j++) {
        checkAbort(signal);
        const { image } = await dec.decode({ frameIndex: needed[j] });
        const s = snap(image);
        image.close();
        byIndex.set(needed[j], { bmp: await s.bmpPromise, fp: s.fp });
        if (onProgress && (j % 5 === 0 || j === needed.length - 1)) {
          onProgress(T("conv.readingGif", { cur: j + 1, total: needed.length }), (j + 1) / needed.length);
        }
      }
    } finally {
      dec.close();
    }
    const frames = want.map((k) => byIndex.get(k));
    log("info", "gif:quadros", {
      quadrosGif: info.frames,
      usados: needed.length,
      quadros: frames.length,
      fpsCaptura: fps,
      ladoCaptura: side,
      duracaoGif: info.duration,
      ms: Math.round(performance.now() - t0),
    });
    return frames;
  }

  async function probeImage(file) {
    let bmp;
    try {
      bmp = await createImageBitmap(file);
    } catch (e) {
      throw new Error(T("conv.readImgErr", { msg: e && e.message ? e.message : e }));
    }
    const out = { width: bmp.width, height: bmp.height, animated: false };
    bmp.close();
    if (isAnimationFile(file) && typeof ImageDecoder !== "undefined") {
      try {
        out.animated = (await probeAnimation(file)).animated;
      } catch (e) {
        /* usa como imagem fixa */
      }
    }
    return out;
  }

  async function captureImage(file, side, mode) {
    const bmp = await createImageBitmap(file);
    try {
      const s = makeSnapper(side, mode)(bmp);
      return { bmp: await s.bmpPromise, fp: s.fp };
    } finally {
      bmp.close();
    }
  }

  function fitTimeline(captured, capDur, dur, fps, fit) {
    const n = Math.max(1, Math.round(dur * fps));
    if (n === captured.length) return captured;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / fps;
      const tv = fit === "repetir" ? t % capDur : Math.min(t, capDur);
      out[i] = captured[Math.max(0, Math.min(captured.length - 1, Math.floor(tv * fps)))];
    }
    return out;
  }

  // ---------------------------------------------------------------- WebP + EXIF WhatsApp
  function readChunks(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
    if (tag(0) !== "RIFF" || tag(8) !== "WEBP") throw new Error(T("conv.invalidWebp"));
    const chunks = [];
    let i = 12;
    while (i + 8 <= bytes.length) {
      const fourcc = tag(i);
      const size = dv.getUint32(i + 4, true);
      chunks.push({ fourcc, data: bytes.subarray(i + 8, i + 8 + size) });
      i += 8 + size + (size & 1);
    }
    return chunks;
  }

  function chunk(fourcc, data) {
    const pad = data.length & 1;
    const out = new Uint8Array(8 + data.length + pad);
    out.set(te.encode(fourcc), 0);
    new DataView(out.buffer).setUint32(4, data.length, true);
    out.set(data, 8);
    return out;
  }

  function concat(parts) {
    const len = parts.reduce((a, p) => a + p.length, 0);
    const out = new Uint8Array(len);
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }

  function u24(arr, off, v) {
    arr[off] = v & 255;
    arr[off + 1] = (v >> 8) & 255;
    arr[off + 2] = (v >> 16) & 255;
  }

  async function encodeStaticFrame(bitmap, quality, canvas, ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await canvas.convertToBlob({ type: "image/webp", quality });
    if (blob.type !== "image/webp") throw new Error(T("conv.noWebpSupport", { type: blob.type }));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const parts = readChunks(bytes).filter((c) => c.fourcc === "ALPH" || c.fourcc === "VP8 " || c.fourcc === "VP8L");
    if (!parts.some((c) => c.fourcc === "VP8 " || c.fourcc === "VP8L")) throw new Error(T("conv.webpNoData"));
    const payload = concat(parts.map((c) => chunk(c.fourcc, c.data)));
    const hasAlpha = parts.some((c) => c.fourcc === "ALPH" || c.fourcc === "VP8L");
    return { payload, hasAlpha };
  }

  function buildAnimatedWebp(frames, exif, side = SIDE) {
    const anyAlpha = frames.some((f) => f.hasAlpha);
    const vp8x = new Uint8Array(10);
    vp8x[0] = 0x02 | (anyAlpha ? 0x10 : 0) | (exif ? 0x08 : 0);
    u24(vp8x, 4, side - 1);
    u24(vp8x, 7, side - 1);
    const anim = new Uint8Array(6);
    const parts = [chunk("VP8X", vp8x), chunk("ANIM", anim)];
    for (const f of frames) {
      const hdr = new Uint8Array(16);
      u24(hdr, 0, 0);
      u24(hdr, 3, 0);
      u24(hdr, 6, side - 1);
      u24(hdr, 9, side - 1);
      u24(hdr, 12, Math.max(1, Math.min(0xffffff, f.durationMs)));
      hdr[15] = 0x02;
      parts.push(chunk("ANMF", concat([hdr, f.payload])));
    }
    if (exif) parts.push(chunk("EXIF", exif));
    const body = concat(parts);
    const riff = new Uint8Array(12);
    riff.set(te.encode("RIFF"), 0);
    new DataView(riff.buffer).setUint32(4, 4 + body.length, true);
    riff.set(te.encode("WEBP"), 8);
    return concat([riff, body]);
  }

  function buildStillWebp(frame, exif, side = SIDE) {
    const vp8x = new Uint8Array(10);
    vp8x[0] = (frame.hasAlpha ? 0x10 : 0) | (exif ? 0x08 : 0);
    u24(vp8x, 4, side - 1);
    u24(vp8x, 7, side - 1);
    const body = concat([chunk("VP8X", vp8x), frame.payload].concat(exif ? [chunk("EXIF", exif)] : []));
    const riff = new Uint8Array(12);
    riff.set(te.encode("RIFF"), 0);
    new DataView(riff.buffer).setUint32(4, 4 + body.length, true);
    riff.set(te.encode("WEBP"), 8);
    return concat([riff, body]);
  }

  function exifWhatsApp(meta) {
    const js = te.encode(JSON.stringify(meta));
    const out = new Uint8Array(26 + js.length);
    const dv = new DataView(out.buffer);
    out.set([0x4d, 0x4d, 0x00, 0x2a], 0);
    dv.setUint32(4, 8);
    dv.setUint16(8, 1);
    dv.setUint16(10, 0x5741);
    dv.setUint16(12, 7);
    dv.setUint32(14, js.length);
    dv.setUint32(18, 26);
    dv.setUint32(22, 0);
    out.set(js, 26);
    return out;
  }

  function sameBytes(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function plan(nCaptured, dur, fps, captureFps) {
    const totalMs = Math.round(dur * 1000);
    const count = Math.max(1, Math.round(dur * fps));
    const out = [];
    for (let k = 0; k < count; k++) {
      const startMs = Math.round((k * 1000) / fps);
      const endMs = k === count - 1 ? totalMs : Math.min(totalMs, Math.round(((k + 1) * 1000) / fps));
      const idx = Math.min(nCaptured - 1, Math.round((k * captureFps) / fps));
      out.push({ idx, durationMs: Math.max(1, endMs - startMs) });
    }
    return out;
  }

  async function encodeWebp(an, side, fps, exifMeta, { onProgress, signal, syncMs = 0, still = false }) {
    const { frames, dur, captureFps } = an;
    const WORKERS = 4;
    const pool = Array.from({ length: WORKERS }, () => {
      const canvas = new OffscreenCanvas(side, side);
      return { canvas, ctx: canvas.getContext("2d") };
    });
    const p = plan(frames.length, dur, fps, captureFps);
    const dedupPlan = [];
    let lastF = null;
    for (let k = 0; k < p.length; k++) {
      const f = frames[p[k].idx];
      if (dedupPlan.length && lastF && (f === lastF || sameBytes(f.fp, lastF.fp))) {
        dedupPlan[dedupPlan.length - 1].durationMs += p[k].durationMs;
      } else {
        dedupPlan.push({ f, durationMs: p[k].durationMs });
        lastF = f;
      }
    }
    const uniqFrames = Array.from(new Set(dedupPlan.map((d) => d.f)));
    const qStart = Q_BY_SIDE[side] || 0.5;
    const qList = [];
    for (let q = qStart; q >= Q_MIN - 1e-9; q -= 0.1) qList.push(+q.toFixed(2));
    if (qList[qList.length - 1] > Q_MIN) qList.push(Q_MIN);
    const attempts = [];
    let best = null;
    for (let i = 0; i < qList.length; i++) {
      const q = qList[i];
      if (best && an.sampleBytes && i < qList.length - 1) {
        const ratio = sampleAvg(an, side, q) / sampleAvg(an, side, best.q);
        if (ratio > 0 && best.bytes.length * ratio > MAX_STICKER_BYTES * 0.98) {
          attempts.push({ q, saltado: true, previsto: Math.round(best.bytes.length * ratio) });
          continue;
        }
      }
      const cache = new Map();
      for (let b = 0; b < uniqFrames.length; b += WORKERS) {
        checkAbort(signal);
        const slice = uniqFrames.slice(b, b + WORKERS);
        const encoded = await Promise.all(
          slice.map((f, idx) => encodeStaticFrame(f.bmp, q, pool[idx].canvas, pool[idx].ctx))
        );
        for (let idx = 0; idx < slice.length; idx++) cache.set(slice[idx], encoded[idx]);
        if (onProgress && (b % 8 === 0 || b + WORKERS >= uniqFrames.length)) {
          const cur = Math.min(uniqFrames.length, b + WORKERS);
          onProgress(T("conv.encoding", { side, fps, q: Math.round(q * 100), cur, total: uniqFrames.length }), cur / uniqFrames.length);
        }
      }
      const out = [];
      for (let k = 0; k < dedupPlan.length; k++) {
        const enc = cache.get(dedupPlan[k].f);
        const prev = out[out.length - 1];
        if (prev && sameBytes(prev.payload, enc.payload)) prev.durationMs += dedupPlan[k].durationMs;
        else out.push({ payload: enc.payload, hasAlpha: enc.hasAlpha, durationMs: dedupPlan[k].durationMs });
      }
      if (syncMs > 0 && !still) out[0] = { ...out[0], durationMs: out[0].durationMs + syncMs };
      const bytes = still
        ? buildStillWebp(out[0], exifWhatsApp(exifMeta), side)
        : buildAnimatedWebp(out, exifWhatsApp(exifMeta), side);
      attempts.push({ q, bytes: bytes.length, quadros: out.length });
      best = { bytes, side, fps, q, frames: out.length };
      if (bytes.length <= MAX_STICKER_BYTES) break;
    }
    log("info", "webp:tentativas", { side, fps, tentativas: attempts });
    if (!best || best.bytes.length > MAX_STICKER_BYTES) {
      throw new Error(T("conv.tooBig", { kb: Math.round(best.bytes.length / 1000) }));
    }
    return best;
  }

  function sampleAvg(an, side, q) {
    const m = an.sampleBytes && an.sampleBytes[side];
    if (!m) return 0;
    if (m[q] != null) return m[q];
    const qs = Object.keys(m).map(Number).sort((x, y) => x - y);
    if (q <= qs[0]) return m[qs[0]];
    if (q >= qs[qs.length - 1]) return m[qs[qs.length - 1]];
    for (let i = 0; i < qs.length - 1; i++) {
      if (q >= qs[i] && q <= qs[i + 1]) {
        const t = (q - qs[i]) / (qs[i + 1] - qs[i]);
        return m[qs[i]] + t * (m[qs[i + 1]] - m[qs[i]]);
      }
    }
    return 0;
  }

  // ---------------------------------------------------------------- áudio + Ogg/Opus
  const audioCache = new WeakMap();
  function decodeAudioFile(file) {
    if (!audioCache.has(file)) {
      const p = (async () => {
        const buf = await file.arrayBuffer();
        try {
          const dctx = new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE);
          return await dctx.decodeAudioData(buf);
        } catch (e) {
          const err = new Error(T("conv.audioReadErr", { msg: e && e.message ? e.message : e }));
          err.cause = e;
          throw err;
        }
      })();
      p.catch(() => audioCache.delete(file));
      audioCache.set(file, p);
    }
    return audioCache.get(file);
  }

  async function probeAudio(file, buckets = 1200) {
    const d = await decodeAudioFile(file);
    const chans = Array.from({ length: d.numberOfChannels }, (_, c) => d.getChannelData(c));
    const per = Math.max(1, Math.floor(d.length / buckets));
    const peaks = new Float32Array(Math.ceil(d.length / per));
    let max = 0;
    for (let b = 0; b < peaks.length; b++) {
      let p = 0;
      const end = Math.min(d.length, (b + 1) * per);
      for (const ch of chans) {
        for (let i = b * per; i < end; i += 4) {
          const a = Math.abs(ch[i]);
          if (a > p) p = a;
        }
      }
      peaks[b] = p;
      if (p > max) max = p;
    }
    return { duration: d.duration, channels: d.numberOfChannels, peaks, peakMax: max };
  }

  async function extractAudio(file, start, dur, fadeMs = 0, stereo = false) {
    const decoded = await decodeAudioFile(file);
    if (decoded.duration < start + 0.05) {
      throw new Error(T("conv.audioShort", { dur: decoded.duration.toFixed(2), start: start.toFixed(2) }));
    }
    const len = Math.max(1, Math.round(dur * SAMPLE_RATE));
    const channels = stereo && decoded.numberOfChannels >= 2 ? 2 : 1;
    const octx = new OfflineAudioContext(channels, len, SAMPLE_RATE);
    const src = octx.createBufferSource();
    src.buffer = decoded;
    src.connect(octx.destination);
    src.start(0, start, dur);
    const rendered = await octx.startRendering();
    const chans = Array.from({ length: channels }, (_, c) => rendered.getChannelData(c));
    if (fadeMs > 0) {
      for (const pcm of chans) {
        const f = Math.min(Math.floor(pcm.length / 2), Math.round((fadeMs / 1000) * SAMPLE_RATE));
        for (let i = 0; i < f; i++) {
          const g = i / f;
          pcm[i] *= g;
          pcm[pcm.length - 1 - i] *= g;
        }
      }
    }
    let peak = 0, sumsq = 0;
    for (const pcm of chans) {
      for (let i = 0; i < pcm.length; i++) {
        const a = Math.abs(pcm[i]);
        if (a > peak) peak = a;
        sumsq += pcm[i] * pcm[i];
      }
    }
    const rms = Math.sqrt(sumsq / (len * channels));
    log("info", "audio:pcm", {
      canaisOriginais: decoded.numberOfChannels,
      canais: channels,
      rateOriginal: decoded.sampleRate,
      duracaoAudio: decoded.duration,
      amostras: len,
      pico: +peak.toFixed(4),
      rms: +rms.toFixed(4),
    });
    if (peak < 0.0005) log("warn", "audio:silencio", "O trecho escolhido parece não ter som");
    return chans;
  }

  async function encodeOpus(chans, bitrate = 32000) {
    if (typeof AudioEncoder === "undefined") throw new Error(T("conv.noAudioEncoder"));
    const nch = chans.length;
    const base = { codec: "opus", sampleRate: SAMPLE_RATE, numberOfChannels: nch, bitrate };
    const opus =
      nch === 2
        ? { frameDuration: 20000, complexity: 10, application: "audio", signal: "music" }
        : { frameDuration: 20000, complexity: 10, application: "voip", signal: "voice" };
    const candidates = [
      { ...base, bitrateMode: "variable", opus },
      { ...base, bitrateMode: "variable", opus: { frameDuration: 20000 } },
      base,
    ];
    let config = null;
    for (const c of candidates) {
      try {
        if ((await AudioEncoder.isConfigSupported(c)).supported) {
          config = c;
          break;
        }
      } catch (e) {
        /* testa próximo */
      }
    }
    if (!config) throw new Error(T("conv.noOpus"));
    const packets = [];
    let description = null;
    let encError = null;
    const enc = new AudioEncoder({
      output: (chunkOut, meta) => {
        const b = new Uint8Array(chunkOut.byteLength);
        chunkOut.copyTo(b);
        packets.push(b);
        if (!description && meta && meta.decoderConfig && meta.decoderConfig.description) {
          const d = meta.decoderConfig.description;
          description =
            d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
        }
      },
      error: (e) => {
        encError = e;
      },
    });
    enc.configure(config);
    const BLOCK = 960 * 50;
    const total = chans[0].length;
    for (let i = 0; i < total; i += BLOCK) {
      const n = Math.min(BLOCK, total - i);
      const data = new Float32Array(n * nch);
      chans.forEach((pcm, c) => data.set(pcm.subarray(i, i + n), c * n));
      const ad = new AudioData({
        format: "f32-planar",
        sampleRate: SAMPLE_RATE,
        numberOfFrames: n,
        numberOfChannels: nch,
        timestamp: Math.round((i / SAMPLE_RATE) * 1e6),
        data,
      });
      enc.encode(ad);
      ad.close();
    }
    await enc.flush();
    enc.close();
    if (encError) throw encError;
    let preSkip = 312;
    if (description && description.length >= 12 && String.fromCharCode(...description.subarray(0, 8)) === "OpusHead") {
      preSkip = description[10] | (description[11] << 8);
    }
    return { packets, preSkip, config };
  }

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let r = i << 24;
      for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
      t[i] = r >>> 0;
    }
    return t;
  })();

  function oggCrc(bytes) {
    let c = 0;
    for (let i = 0; i < bytes.length; i++) c = ((c << 8) ^ CRC_TABLE[((c >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
    return c >>> 0;
  }

  function oggPage(headerType, granule, serial, seq, packetList) {
    const lacing = [];
    for (const p of packetList) {
      let len = p.length;
      while (len >= 255) {
        lacing.push(255);
        len -= 255;
      }
      lacing.push(len);
    }
    if (lacing.length > 255) throw new Error(T("conv.oggSegments"));
    const dataLen = packetList.reduce((a, p) => a + p.length, 0);
    const page = new Uint8Array(27 + lacing.length + dataLen);
    const dv = new DataView(page.buffer);
    page.set(te.encode("OggS"), 0);
    page[4] = 0;
    page[5] = headerType;
    dv.setBigInt64(6, BigInt(granule), true);
    dv.setUint32(14, serial, true);
    dv.setUint32(18, seq, true);
    dv.setUint32(22, 0, true);
    page[26] = lacing.length;
    page.set(lacing, 27);
    let o = 27 + lacing.length;
    for (const p of packetList) {
      page.set(p, o);
      o += p.length;
    }
    dv.setUint32(22, oggCrc(page), true);
    return page;
  }

  function buildOggOpus(packets, preSkip, totalSamples, channels = 1) {
    const serial = (Math.random() * 0xffffffff) >>> 0;
    const head = new Uint8Array(19);
    head.set(te.encode("OpusHead"), 0);
    head[8] = 1;
    head[9] = channels;
    new DataView(head.buffer).setUint16(10, preSkip, true);
    new DataView(head.buffer).setUint32(12, SAMPLE_RATE, true);
    const vendor = te.encode("LoudStickers");
    const tags = new Uint8Array(8 + 4 + vendor.length + 4);
    tags.set(te.encode("OpusTags"), 0);
    new DataView(tags.buffer).setUint32(8, vendor.length, true);
    tags.set(vendor, 12);
    const pages = [oggPage(0x02, 0, serial, 0, [head]), oggPage(0x00, 0, serial, 1, [tags])];
    const finalGranule = preSkip + totalSamples;
    const PER_PAGE = 50;
    let seq = 2;
    for (let i = 0; i < packets.length; i += PER_PAGE) {
      const group = packets.slice(i, i + PER_PAGE);
      const last = i + PER_PAGE >= packets.length;
      const granule = last ? finalGranule : Math.min(finalGranule, preSkip + (i + group.length) * 960);
      pages.push(oggPage(last ? 0x04 : 0x00, granule, serial, seq++, group));
    }
    return concat(pages);
  }

  async function sha256b64(bytes) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    let s = "";
    for (const b of h) s += String.fromCharCode(b);
    return btoa(s);
  }

  async function verifyOgg(bytes) {
    try {
      const ctx = new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE);
      const buf = await ctx.decodeAudioData(bytes.slice().buffer);
      return { ok: true, duracao: +buf.duration.toFixed(3), canais: buf.numberOfChannels };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  }

  // ---------------------------------------------------------------- metadados
  async function packIdFor(packName, publisher) {
    if (!packName && !publisher) return crypto.randomUUID();
    const h = new Uint8Array(
      await crypto.subtle.digest("SHA-256", te.encode("loudstickers|" + packName + "|" + publisher))
    );
    const x = Array.from(h.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
    return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
  }

  function normalizeEmojis(emojiInput) {
    const raw = String(emojiInput || "").trim();
    if (!raw) return ["🔊"];
    const parts = Array.from(raw.replace(/\s+/g, " ").split(" ").filter(Boolean)).slice(0, 3);
    return parts.length ? parts : ["🔊"];
  }

  async function stickerMeta({ packName = "", publisher = "", emoji = "🔊", soundSha }) {
    packName = String(packName || "").trim().slice(0, 128);
    publisher = String(publisher || "").trim().slice(0, 128);
    const meta = { "sticker-pack-id": await packIdFor(packName, publisher) };
    if (packName) meta["sticker-pack-name"] = packName;
    if (publisher) meta["sticker-pack-publisher"] = publisher;
    meta.emojis = normalizeEmojis(emoji);
    meta["sound-sha256"] = soundSha;
    return meta;
  }

  async function retagWebp(blob, { packName, publisher, emoji, soundSha }) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const chunks = readChunks(bytes).filter((c) => c.fourcc !== "EXIF");
    const vp8x = chunks.find((c) => c.fourcc === "VP8X");
    if (vp8x) {
      const d = new Uint8Array(vp8x.data);
      d[0] |= 0x08;
      vp8x.data = d;
    }
    const meta = await stickerMeta({ packName, publisher, emoji, soundSha });
    const body = concat(
      [te.encode("WEBP")].concat(
        chunks.map((c) => chunk(c.fourcc, c.data)),
        [chunk("EXIF", exifWhatsApp(meta))]
      )
    );
    const riff = new Uint8Array(8);
    riff.set(te.encode("RIFF"), 0);
    new DataView(riff.buffer).setUint32(4, body.length, true);
    return new Blob([concat([riff, body])], { type: "image/webp" });
  }

  // ---------------------------------------------------------------- API pública
  async function analyze({ file, start = 0, duration, mode = "ajustar", visual, audio, fit = "repetir", onProgress, signal }) {
    if (!visual) visual = { kind: "video", file, start, dur: duration };
    if (!audio) audio = { file: visual.file, start: visual.start, dur: visual.dur };
    const prog = onProgress || (() => {});
    const t0 = performance.now();
    const vDur = visual.kind === "image" ? audio.dur : visual.dur;
    const dur = visual.kind === "image" || fit !== "independiente" ? audio.dur : vDur;
    const capDur = Math.min(vDur, dur);
    const base = { file: visual.file, start: visual.start || 0, visual, audio, fit, dur, vDur, mode };

    if (visual.kind === "image") {
      log("info", "analisar:parametros", {
        tipo: "imagem",
        arquivo: visual.file.name,
        bytes: visual.file.size,
        duracaoAudio: audio.dur,
        modo: mode,
      });
      prog(T("conv.readingImage"), 0.3);
      const f = await captureImage(visual.file, SIDE, mode);
      const cells = SIDES.map((side) => ({ side, fps: 1, estado: "ok", score: side }));
      const an = {
        ...base,
        frames: [f],
        captureFps: 1,
        captureSide: SIDE,
        distinct: { 1: 1 },
        cells,
        auto: cells[0],
        ms: Math.round(performance.now() - t0),
      };
      prog(T("conv.imageReady"), 1);
      return an;
    }

    const captureFps = captureFpsFor(dur);
    const slots = Math.ceil(capDur * captureFps);
    const captureSide = Math.max(64, Math.min(SIDE, Math.floor(Math.sqrt(CAPTURE_MEM_BYTES / (4 * slots)))));
    log("info", "analisar:parametros", {
      tipo: visual.kind,
      arquivo: visual.file.name,
      bytes: visual.file.size,
      inicio: visual.start || 0,
      duracaoImagem: vDur,
      audioSeparado: audio.file !== visual.file,
      duracaoAudio: audio.dur,
      ajuste: fit,
      duracaoFigurinha: dur,
      modo: mode,
      captureFps,
      captureSide,
    });
    const capProg = (t, f) => prog(t, f * 0.8);
    const captured =
      visual.kind === "gif"
        ? await captureAnimation(visual.file, capDur, captureFps, captureSide, mode, capProg, signal)
        : await captureFrames(visual.file, visual.start || 0, capDur, captureFps, captureSide, mode, capProg, signal, "saltos", visual.crop || null);

    const frames = fitTimeline(captured, capDur, dur, captureFps, fit);
    const sides = SIDES.filter((x) => x <= captureSide);
    const fpsList = FPS_LIST.filter((x) => x <= captureFps);
    const distinct = {};
    for (const f of fpsList) {
      const p = plan(frames.length, dur, f, captureFps);
      let d = 0;
      for (let k = 0; k < p.length; k++) {
        const a = frames[p[k].idx], b = k ? frames[p[k - 1].idx] : null;
        if (!b || (a !== b && !sameBytes(a.fp, b.fp))) d++;
      }
      distinct[f] = d;
    }

    const uniq = [];
    for (let i = 0; i < frames.length; i++) {
      if (!i || (frames[i] !== frames[i - 1] && !sameBytes(frames[i].fp, frames[i - 1].fp))) uniq.push(frames[i]);
    }
    const M = Math.min(8, uniq.length);
    const sample = Array.from(
      { length: M },
      (_, i) => uniq[Math.min(uniq.length - 1, Math.floor(((i + ((i * 0.618) % 1)) * uniq.length) / M))]
    );
    const overhead = 32;
    const sampleBytes = {};
    const maxFpsRec = Math.min(MAX_REC_FPS, captureFps);
    const maxFpsScore = FPS_SCORE[maxFpsRec] || 100.5;
    let bestOkScore = -Infinity;
    let done = 0;
    for (let si = 0; si < sides.length; si++) {
      const side = sides[si];
      const WORKERS = Math.min(4, sample.length || 1);
      const pool = Array.from({ length: WORKERS }, () => {
        const canvas = new OffscreenCanvas(side, side);
        return { canvas, ctx: canvas.getContext("2d") };
      });
      sampleBytes[side] = {};
      for (const q of [Q_BY_SIDE[side], Q_MIN]) {
        if (sampleBytes[side][q] != null) continue;
        let sum = 0;
        for (let b = 0; b < sample.length; b += WORKERS) {
          checkAbort(signal);
          const slice = sample.slice(b, b + WORKERS);
          const encs = await Promise.all(
            slice.map((f, idx) => encodeStaticFrame(f.bmp, q, pool[idx].canvas, pool[idx].ctx))
          );
          for (const e of encs) sum += e.payload.length;
        }
        sampleBytes[side][q] = sum / sample.length;
      }
      for (const fps of fpsList) {
        if (fps > MAX_REC_FPS) continue;
        const est = (sampleBytes[side][Q_BY_SIDE[side]] + overhead) * distinct[fps] + 400;
        if (est <= SAFE_BYTES) {
          const sc = score(side, fps);
          if (sc > bestOkScore) bestOkScore = sc;
        }
      }
      prog(T("conv.calculating"), 0.8 + (0.2 * ++done) / sides.length);
      const nextSide = sides[si + 1];
      if (nextSide != null && bestOkScore >= maxFpsScore + (40 * nextSide) / 512) break;
    }

    const cells = [];
    for (const side of SIDES) {
      for (const fps of FPS_LIST) {
        if (!sampleBytes[side] || distinct[fps] == null) {
          cells.push({ side, fps, estado: "fuera" });
          continue;
        }
        const n = distinct[fps];
        const est = (sampleBytes[side][Q_BY_SIDE[side]] + overhead) * n + 400;
        const estMin = (sampleBytes[side][Q_MIN] + overhead) * n + 400;
        const estado = est <= SAFE_BYTES ? "ok" : estMin <= SAFE_BYTES ? "baja" : "no";
        cells.push({ side, fps, est: Math.round(est), estMin: Math.round(estMin), estado, score: score(side, fps) });
      }
    }

    const pick = (st, maxFps = Infinity) =>
      cells.filter((c) => c.estado === st && c.fps <= maxFps).sort((x, y) => y.score - x.score)[0];
    const auto = pick("ok", MAX_REC_FPS) || pick("baja", MAX_REC_FPS) || pick("ok") || pick("baja") || null;
    const an = { ...base, frames, captureFps, captureSide, sampleBytes, distinct, cells, auto, ms: Math.round(performance.now() - t0) };

    log("info", "analisar:resultado", {
      ms: an.ms,
      captureFps,
      captureSide,
      distintos: distinct,
      amostra: M,
      auto: auto && { side: auto.side, fps: auto.fps, est: auto.est, estado: auto.estado },
      cabem: cells.filter((c) => c.estado === "ok").length,
      comMenosQualidade: cells.filter((c) => c.estado === "baja").length,
    });
    prog(T("conv.optionsReady"), 1);
    return an;
  }

  function release(an) {
    if (!an || !an.frames) return;
    for (const f of new Set(an.frames)) {
      try {
        f.bmp.close();
      } catch (e) {
        /* já fechado */
      }
    }
    an.frames = null;
  }

  function audioPlan(dur, channels = 1) {
    const [minBr, maxBr] = channels === 2 ? [24000, 64000] : [12000, 32000];
    const bitrate = Math.max(minBr, Math.min(maxBr, Math.floor((0.9 * MAX_AUDIO_BYTES * 8) / dur)));
    const bytes = Math.round((bitrate / 8) * dur);
    return {
      bitrate,
      bytes,
      fits: bytes <= 0.97 * MAX_AUDIO_BYTES,
      maxMinutes: Math.floor((0.9 * MAX_AUDIO_BYTES * 8) / minBr / 60),
    };
  }

  async function create(an, { side, fps, syncMs = 0, still = false, stereo = false, audio = null, onProgress, signal, packName = "", publisher = "", emoji = "🔊" }) {
    if (!an || !an.frames) throw new Error(T("conv.calcFirst"));
    syncMs = Math.max(0, Math.min(1000, Math.round(+syncMs || 0)));
    still = !!still && an.visual.kind === "image";
    const prog = onProgress || (() => {});
    const t0 = performance.now();
    const { dur } = an;
    const A = audio || an.audio;
    if (an.visual.kind === "image" || an.fit !== "independiente") {
      if (Math.abs(A.dur - an.audio.dur) > 0.002) throw new Error(T("conv.audioChanged"));
    }
    const cell = an.cells.find((c) => c.side === side && c.fps === fps);
    log("info", "criar:parametros", {
      side,
      fps,
      compensacaoMs: syncMs,
      estatico: still,
      estereo: !!stereo,
      estimado: cell && cell.est,
      estado: cell && cell.estado,
    });

    prog(T("conv.extractingAudio"), 0);
    const pcm = await extractAudio(A.file, A.start, A.dur, A.file !== an.visual.file ? 8 : 0, stereo);
    const nch = pcm.length;
    const ap = audioPlan(A.dur, nch);
    const bitrate = ap.bitrate;
    if (!ap.fits) throw new Error(T("conv.audioTooLong", { sec: Math.round(A.dur), min: ap.maxMinutes }));
    checkAbort(signal);
    prog(T("conv.encodingAudio"), 0.05);
    const { packets, preSkip, config } = await encodeOpus(pcm, bitrate);
    const ogg = buildOggOpus(packets, preSkip, pcm[0].length, nch);
    if (ogg.length > MAX_AUDIO_BYTES) throw new Error(T("conv.audioTooBig", { kb: Math.round(ogg.length / 1000) }));
    const soundSha = await sha256b64(ogg);
    const oggCheck = await verifyOgg(ogg);
    log(oggCheck.ok ? "info" : "error", "audio:ogg", {
      bytes: ogg.length,
      pacotes: packets.length,
      preSkip,
      config,
      verificacao: oggCheck,
      soundSha256: soundSha,
    });
    if (!oggCheck.ok) throw new Error(T("conv.audioUnplayable", { msg: oggCheck.error }));

    const exifMeta = await stickerMeta({ packName, publisher, emoji, soundSha });
    const w = await encodeWebp(an, side, fps, exifMeta, { onProgress: prog, signal, syncMs, still });
    const info = {
      tipo: an.visual.kind,
      ajuste: an.fit,
      duracion: dur,
      duracionAudio: A.dur,
      segundosAudio: Math.max(1, Math.round(A.dur)),
      fps: an.visual.kind === "image" ? null : w.fps,
      calidad: w.q,
      lado: w.side,
      cuadros: w.frames,
      isAnimated: !still,
      compensacionMs: syncMs,
      webpBytes: w.bytes.length,
      estimado: cell && cell.est,
      oggBytes: ogg.length,
      audioKbps: Math.round(bitrate / 1000),
      canalesAudio: nch,
      soundSha256: soundSha,
      paquete: exifMeta["sticker-pack-name"] || "",
      autor: exifMeta["sticker-pack-publisher"] || "",
      emojis: exifMeta.emojis || ["🔊"],
      msTotal: Math.round(performance.now() - t0),
    };
    log("info", "criar:resultado", info);
    prog(T("conv.done"), 1);
    return {
      webp: new Blob([w.bytes], { type: "image/webp" }),
      ogg: new Blob([ogg], { type: "audio/ogg; codecs=opus" }),
      info,
    };
  }

  async function convert({ file, start = 0, duration, mode = "ajustar", visual, audio, fit, still = false, stereo = false, syncMs = 0, side = "auto", fps = "auto", packName = "", publisher = "", emoji = "🔊", onProgress, signal }) {
    const an = await analyze({ file, start, duration, mode, visual, audio, fit, onProgress, signal });
    try {
      let c = an.auto;
      if (side !== "auto" || fps !== "auto") {
        const ok = an.cells.filter(
          (x) => (side === "auto" || x.side === +side) && (fps === "auto" || x.fps === +fps) && x.estado !== "no" && x.estado !== "fuera"
        );
        c = ok.sort((x, y) => y.score - x.score)[0];
      }
      if (!c) throw new Error(T("conv.noComboFits"));
      const r = await create(an, { side: c.side, fps: c.fps, syncMs, still, stereo, packName, publisher, emoji, onProgress, signal });
      r.analysis = { auto: an.auto, cells: an.cells, ms: an.ms, captureFps: an.captureFps, captureSide: an.captureSide };
      return r;
    } finally {
      release(an);
    }
  }

  async function capabilities() {
    const out = {
      offscreenCanvas: typeof OffscreenCanvas !== "undefined",
      webCodecsAudio: typeof AudioEncoder !== "undefined",
      imageDecoder: typeof ImageDecoder !== "undefined",
      secureContext: typeof isSecureContext !== "undefined" ? isSecureContext : null,
    };
    try {
      const c = new OffscreenCanvas(4, 4);
      c.getContext("2d").fillRect(0, 0, 2, 2);
      const b = await c.convertToBlob({ type: "image/webp", quality: 0.5 });
      out.webpEncode = b.type;
    } catch (e) {
      out.webpEncode = "erro: " + e.message;
    }
    if (out.webCodecsAudio) {
      try {
        out.opus = (await AudioEncoder.isConfigSupported({ codec: "opus", sampleRate: 48000, numberOfChannels: 1, bitrate: 32000 })).supported;
      } catch (e) {
        out.opus = "erro: " + e.message;
      }
    }
    return out;
  }

  LS.convert = convert;
  LS.probeVideo = probeVideo;
  LS.probeAudio = probeAudio;
  LS.probeImage = probeImage;
  LS.probeAnimation = probeAnimation;
  LS.isAnimationFile = isAnimationFile;
  LS.capabilities = capabilities;
  LS.analyze = analyze;
  LS.retagWebp = retagWebp;
  LS.create = create;
  LS.audioPlan = audioPlan;
  LS.release = release;
  LS.limits = { SIDE, MAX_CLIP_SECONDS, MAX_STICKER_BYTES, MAX_AUDIO_BYTES, SIDES, FPS_LIST };
  LS._internals = { buildOggOpus, buildAnimatedWebp, buildStillWebp, fitTimeline, exifWhatsApp, readChunks, plan, sha256b64, score };
})();
