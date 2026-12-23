const $ = id => document.getElementById(id)
const out = $('out'),
  ctx = out.getContext('2d')
const video = $('video')
const W = out.width,
  H = out.height

const RAMP = ' .:-=+*#%@'
const CODE = '01{}[]<>/\\;:=+-*#%&$@ABCDEFXYZ?!'
const LEVELS = 12

// kanvas kecil: 1 piksel = 1 karakter
const small = document.createElement('canvas')
const sctx = small.getContext('2d', { willReadFrequently: true })
// kanvas sumber untuk animasi contoh
const demo = document.createElement('canvas')
demo.width = demo.height = 400
const dctx = demo.getContext('2d')

const atlases = {}
let hasVideo = false,
  recording = false,
  result = null,
  url = null

function clearResult () {
  result = null
  $('save').textContent = 'Simpan sebagai MP4'
  const link = $('link')
  if (link.href) URL.revokeObjectURL(link.href)
  link.removeAttribute('href')
  link.hidden = true
}

/* ---------- pengaturan ---------- */
const ids = [
  'mode',
  'color',
  'cols',
  'bright',
  'contrast',
  'cut',
  'zoom',
  'posy',
  'fit',
  'invert',
  'fps'
]
const defaults = {}
const cfg = {}
function readSettings () {
  for (const id of ids) {
    const el = $(id)
    cfg[id] = el.type === 'checkbox' ? el.checked : el.value
    if (el.type === 'range')
      el.parentNode.querySelector('output').textContent = el.value
  }
  try {
    localStorage.setItem('asciiCfg', JSON.stringify(cfg))
  } catch (e) {}
}
function applySettings (data) {
  for (const id of ids) {
    if (!(id in data)) continue
    const el = $(id)
    if (el.type === 'checkbox') el.checked = data[id]
    else el.value = data[id]
  }
  readSettings()
}
for (const id of ids) {
  const el = $(id)
  defaults[id] = el.type === 'checkbox' ? el.checked : el.value
  el.addEventListener('input', () => {
    readSettings()
    clearResult()
  })
}
let saved = {}
try {
  saved = JSON.parse(localStorage.getItem('asciiCfg')) || {}
} catch (e) {}
applySettings(saved)
$('reset').onclick = () => {
  applySettings(defaults)
  clearResult()
}

/* ---------- atlas huruf (supaya cepat) ---------- */
function atlas (chars, color, cw, ch) {
  const key = chars + color + cw + 'x' + ch
  if (atlases[key]) return atlases[key]
  const c = document.createElement('canvas')
  c.width = cw * chars.length
  c.height = ch * LEVELS
  const g = c.getContext('2d')
  g.font = `bold ${ch}px monospace`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  for (let l = 0; l < LEVELS; l++) {
    g.globalAlpha = 0.25 + (0.75 * (l + 1)) / LEVELS
    for (let i = 0; i < chars.length; i++)
      g.fillText(chars[i], i * cw + cw / 2, l * ch + ch / 2)
  }
  return (atlases[key] = c)
}

/* ---------- animasi contoh ---------- */
function drawDemo (t) {
  const s = t / 1000
  dctx.fillStyle = '#000'
  dctx.fillRect(0, 0, 400, 400)
  const g = dctx.createRadialGradient(
    170 + Math.cos(s) * 40,
    170 + Math.sin(s) * 40,
    5,
    200,
    200,
    120
  )
  g.addColorStop(0, '#fff')
  g.addColorStop(1, '#222')
  dctx.fillStyle = g
  dctx.beginPath()
  dctx.arc(200, 200, 110, 0, Math.PI * 2)
  dctx.fill()
  dctx.strokeStyle = '#aaa'
  dctx.lineWidth = 14
  dctx.beginPath()
  dctx.ellipse(200, 200, 180, 40 + Math.sin(s) * 30, s * 0.4, 0, Math.PI * 2)
  dctx.stroke()
}

/* ---------- render ASCII ---------- */
function render (t) {
  let src = demo,
    sw = 400,
    sh = 400
  if (hasVideo) {
    if (video.readyState < 2) return
    src = video
    sw = video.videoWidth
    sh = video.videoHeight
  } else drawDemo(t)

  const cols = +cfg.cols
  const cw = Math.max(4, Math.floor(W / cols))
  const ch = Math.round(cw * 1.4)
  const nx = Math.ceil(W / cw),
    ny = Math.ceil(H / ch)
  if (small.width !== nx || small.height !== ny) {
    small.width = nx
    small.height = ny
  }

  // hitung posisi video dalam ukuran layar, lalu diperkecil ke grid
  const fit = cfg.fit === 'cover' ? Math.max : Math.min
  const scale = (fit(W / sw, H / sh) * cfg.zoom) / 100
  const dw = sw * scale,
    dh = sh * scale
  const dx = (W - dw) / 2,
    dy = ((H - dh) * cfg.posy) / 100
  sctx.fillStyle = '#000'
  sctx.fillRect(0, 0, nx, ny)
  sctx.drawImage(src, dx / cw, dy / ch, dw / cw, dh / ch)
  const px = sctx.getImageData(0, 0, nx, ny).data

  const chars = cfg.mode === 'ramp' ? RAMP : cfg.mode === 'binary' ? '01' : CODE
  const useVideoColor = cfg.color === 'video'
  const sheet = atlas(chars, useVideoColor ? '#ffffff' : cfg.color, cw, ch)
  const k = cfg.contrast / 100,
    b = +cfg.bright,
    cut = +cfg.cut
  const tick = Math.floor(t / 120) // huruf acak berganti tiap 120 ms

  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)

  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      // lewati area di luar video (penting saat warna dibalik)
      const mx = (x + 0.5) * cw,
        my = (y + 0.5) * ch
      if (mx < dx || mx > dx + dw || my < dy || my > dy + dh) continue

      const i = (y * nx + x) * 4
      let lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
      if (cfg.invert) lum = 255 - lum
      lum = (lum - 128) * k + 128 + b
      if (lum <= cut) continue
      lum = Math.min(255, lum)

      let c
      if (cfg.mode === 'ramp') c = Math.round((lum / 255) * (RAMP.length - 1))
      else {
        const seed =
          (x * 73856093) ^
          (y * 19349663) ^
          (((tick + x * 7 + y * 13) >> 2) * 83492791)
        c = Math.abs(seed) % chars.length
      }
      if (chars[c] === ' ') continue
      const l = Math.min(LEVELS - 1, Math.floor((lum / 256) * LEVELS))
      ctx.drawImage(sheet, c * cw, l * ch, cw, ch, x * cw, y * ch, cw, ch)
    }
  }

  if (useVideoColor) {
    // warnai huruf putih dengan warna asli video
    ctx.globalCompositeOperation = 'multiply'
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(small, 0, 0, nx * cw, ny * ch)
    ctx.imageSmoothingEnabled = true
    ctx.globalCompositeOperation = 'source-over'
  }
}

let last = 0
function loop (t) {
  // saat membuat MP4, gambar diatur oleh proses ekspor
  if (!recording && t - last >= 1000 / cfg.fps - 4) {
    last = t
    render(t)
  }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

/* ---------- pilih video ---------- */
function status (msg) {
  $('status').textContent = msg
}

function loadVideo (file) {
  if (!file || recording) return
  if (url) URL.revokeObjectURL(url)
  url = URL.createObjectURL(file)
  clearResult()
  $('save').disabled = true
  hasVideo = false
  status('Memuat video...')
  video.src = url
  video.onloadeddata = () => {
    hasVideo = true
    $('save').disabled = false
    $('source').textContent = file.name
    status('Atur tampilannya, lalu tekan "Simpan sebagai MP4".')
    video.play().catch(() => status('Ketuk pratinjau untuk memutar video.'))
  }
  video.onerror = () =>
    status('Video ini tidak bisa dibuka browser. Coba format MP4 (H.264).')
}
$('file').onchange = e => loadVideo(e.target.files[0])
document.addEventListener('dragover', e => e.preventDefault())
document.addEventListener('drop', e => {
  e.preventDefault()
  loadVideo(e.dataTransfer.files[0])
})
out.onclick = () => {
  if (hasVideo && !recording) video.paused ? video.play() : video.pause()
}
$('full').onclick = () => {
  const p = $('phone')
  if (document.fullscreenElement) document.exitFullscreen()
  else if (p.requestFullscreen)
    p.requestFullscreen().catch(() =>
      status('Layar penuh tidak didukung di sini.')
    )
  else status('Layar penuh tidak didukung di perangkat ini.')
}
$('phone').addEventListener(
  'dblclick',
  () => document.fullscreenElement && document.exitFullscreen()
)

/* ---------- buat MP4 ---------- */
function setBusy (on) {
  recording = on
  for (const id of ['file', 'save', 'reset', ...ids]) $(id).disabled = on
}

const progress = p =>
  status(
    `Membuat MP4 ${Math.min(
      100,
      Math.round(p * 100)
    )}% — biarkan halaman tetap terbuka.`
  )

function seek (time) {
  return new Promise(done => {
    const timer = setTimeout(done, 3000)
    video.onseeked = () => {
      clearTimeout(timer)
      done()
    }
    video.currentTime = time
  })
}

async function getDuration () {
  if (isFinite(video.duration)) return video.duration
  // sebagian rekaman HP tidak menyimpan durasi: lompat ke ujung dulu
  await seek(1e7)
  return isFinite(video.duration) ? video.duration : video.currentTime
}

async function encoderConfig (fps) {
  if (!window.VideoEncoder || !window.Mp4Muxer) return null
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42002a']) {
    const config = { codec, width: W, height: H, bitrate: 8e6, framerate: fps }
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported)
        return config
    } catch (e) {}
  }
  return null
}

// cara utama: susun MP4 bingkai demi bingkai, FPS tepat sesuai pilihan
async function encodeFrames (config, fps) {
  const duration = await getDuration()
  const total = Math.max(1, Math.round(duration * fps))
  const muxer = new Mp4Muxer.Muxer({
    target: new Mp4Muxer.ArrayBufferTarget(),
    video: { codec: 'avc', width: W, height: H, frameRate: fps },
    fastStart: 'in-memory'
  })
  let failed = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: e => {
      failed = e
    }
  })
  encoder.configure(config)
  for (let i = 0; i < total; i++) {
    if (failed) throw failed
    await seek(Math.min(i / fps + 0.001, duration - 0.001))
    render((i * 1000) / fps)
    const frame = new VideoFrame(out, {
      timestamp: Math.round((i * 1e6) / fps),
      duration: Math.round(1e6 / fps)
    })
    encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 })
    frame.close()
    while (encoder.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 5))
    progress((i + 1) / total)
  }
  await encoder.flush()
  if (failed) throw failed
  encoder.close()
  muxer.finalize()
  return new Blob([muxer.target.buffer], { type: 'video/mp4' })
}

// cadangan: rekam langsung, hanya jika browser bisa merekam MP4
async function recordLive (type, fps) {
  video.loop = false
  await seek(0)
  render(0)
  const chunks = []
  const recorder = new MediaRecorder(out.captureStream(fps), {
    mimeType: type,
    videoBitsPerSecond: 8e6
  })
  recorder.ondataavailable = e => e.data.size && chunks.push(e.data)
  const stopped = new Promise(done => (recorder.onstop = done))
  let prev = 0,
    running = true
  const draw = t => {
    if (!running) return
    if (t - prev >= 1000 / fps - 4) {
      prev = t
      render(t)
      progress(video.currentTime / video.duration)
    }
    requestAnimationFrame(draw)
  }
  video.onended = () => {
    running = false
    recorder.stop()
  }
  await video.play()
  recorder.start(500)
  requestAnimationFrame(draw)
  await stopped
  return new Blob(chunks, { type: 'video/mp4' })
}

async function makeMp4 () {
  const fps = +cfg.fps
  const config = await encoderConfig(fps)
  const liveType = ['video/mp4;codecs=avc1', 'video/mp4'].find(
    t =>
      window.MediaRecorder &&
      out.captureStream &&
      MediaRecorder.isTypeSupported(t)
  )
  if (!config && !liveType) throw new Error('nomp4')
  video.pause()
  return config ? encodeFrames(config, fps) : recordLive(liveType, fps)
}

/* ---------- unduh ---------- */
async function download (blob) {
  const filename = `video-ascii-${cfg.fps}fps.mp4`
  if (window.claude?.use) {
    // saat halaman dibuka di Claude
    const downloads = await window.claude.use('downloads')
    if (!downloads) throw { code: 'unavailable' }
    await downloads.save({ filename, data: blob })
  } else {
    // saat dibuka langsung di browser
    const link = $('link')
    if (!link.href) link.href = URL.createObjectURL(blob)
    link.download = filename
    link.hidden = false // cadangan kalau unduhan otomatis diblokir
    const a = link.cloneNode()
    a.hidden = true
    document.body.appendChild(a)
    a.click()
    a.remove()
  }
}

$('save').onclick = async () => {
  if (!hasVideo || recording) return
  if (!result) {
    setBusy(true)
    try {
      result = await makeMp4()
    } catch (e) {
      status(
        e.message === 'nomp4'
          ? 'Browser ini tidak bisa membuat MP4. Buka dengan Chrome versi terbaru.'
          : 'Gagal membuat MP4. Coba video yang lebih pendek atau muat ulang halaman.'
      )
      return
    } finally {
      setBusy(false)
      video.loop = true
      video.play().catch(() => {})
    }
    $('save').textContent = `Unduh MP4 (${(result.size / 1048576).toFixed(
      1
    )} MB)`
  }
  try {
    await download(result)
    status('Video diunduh. Cek folder Unduhan atau Galeri.')
  } catch (e) {
    if (e.code === 'declined')
      status('Unduhan dibatalkan. Tekan tombol unduh lagi.')
    else if (e.code === 'rate_limited')
      status('Tunggu sebentar, lalu tekan tombol unduh lagi.')
    else
      status(
        `Video sudah jadi, tetapi tampilan ini menolak unduhan (${
          e.code || 'error'
        }). Buka halaman ini di Chrome.`
      )
  }
}
