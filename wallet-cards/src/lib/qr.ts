import QRCode from 'qrcode'

// A QR code as inline SVG, black on white so every phone camera reads it.
export function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
}
