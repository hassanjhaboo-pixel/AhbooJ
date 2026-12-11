'use client'

// Reads the QR on a customer's card with the phone camera, then opens that
// customer. Uses jsQR because iPhones do not have a built-in barcode reader
// in the browser.
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import jsQR from 'jsqr'

export function Scanner({ slug }: { slug: string }) {
  const router = useRouter()
  const video = useRef<HTMLVideoElement>(null)
  const [on, setOn] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (!on) return
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    let done = false
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        stream = s
        if (!video.current) return
        video.current.srcObject = s
        video.current.play().catch(() => {})
        timer = setInterval(() => {
          const v = video.current
          if (done || !v || !ctx || v.readyState < 2) return
          canvas.width = v.videoWidth
          canvas.height = v.videoHeight
          ctx.drawImage(v, 0, 0)
          const found = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
          const code = found?.data.trim().toUpperCase()
          if (code && /^[0-9A-Z]{8}$/.test(code)) {
            done = true
            if (navigator.vibrate) navigator.vibrate(60)
            router.push(`/counter/${slug}/c/${code}`)
          }
        }, 250)
      })
      .catch(() => {
        setProblem('The camera did not open. Allow camera access for this site, or type the code under the QR instead.')
        setOn(false)
      })

    return () => {
      done = true
      if (timer) clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [on, router, slug])

  return (
    <div className="scanner">
      {on ? (
        <>
          <video ref={video} playsInline muted className="scanner-video" />
          <button className="btn secondary" onClick={() => setOn(false)}>Stop camera</button>
        </>
      ) : (
        <button className="btn big" onClick={() => { setProblem(null); setOn(true) }}>Scan a card</button>
      )}
      {problem && <p className="error">{problem}</p>}
    </div>
  )
}
