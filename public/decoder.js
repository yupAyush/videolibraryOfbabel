// Seek to a fixed timestamp per sample. Playback speed never affects the count.
async function sampleFilm(file, signal, progress) {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const url = URL.createObjectURL(file)
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 54
  const ctx = canvas.getContext('2d', {willReadFrequently:true})

  function waitFor(event, start) {
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timeout)
        video.removeEventListener(event, done)
        video.removeEventListener('error', fail)
        signal.removeEventListener('abort', fail)
      }
      function done() { cleanup(); resolve() }
      function fail() { cleanup(); reject(new Error('Frame unavailable')) }
      const timeout = setTimeout(fail, 15000)
      video.addEventListener(event, done)
      video.addEventListener('error', fail)
      signal.addEventListener('abort', fail)
      if (signal.aborted) return fail()
      try { start() } catch { fail() }
    })
  }

  try {
    await waitFor('loadedmetadata', () => { video.src = url })
    if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0)
      throw new Error('Missing video track or duration')
    const count = Math.max(1, Math.min(240, Math.round(video.duration * 8)))
    const size = canvas.width * canvas.height
    const pixels = new Uint8Array(count * size)
    for (let i = 0; i < count; i++) {
      await waitFor('seeked', () => {
        video.currentTime = Math.min((i + 0.5) / 8, (i / 8 + video.duration) / 2)
      })
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      for (let j = 0; j < size; j++) {
        const k = j * 4
        pixels[i * size + j] = (77 * rgba[k] + 150 * rgba[k+1] + 29 * rgba[k+2] + 128) >> 8
      }
      progress(i + 1, count)
    }
    return pixels
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}
