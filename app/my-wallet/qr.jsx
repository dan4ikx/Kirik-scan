'use client';

import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { isAddress } from '../ledger';
import { Copy, Icon } from '../ui';

export function Receive({ address }) {
  return <section className="wallet-form receive">
    <h2>Получить KIR</h2>
    <p>Покажите QR-код отправителю или скопируйте адрес.</p>
    <QRCodeSVG value={address} size={248} level="M" marginSize={4} title="QR-код адреса кошелька" />
    <div className="receive-address"><code>{address}</code><Copy value={address} label="адрес" /></div>
  </section>;
}

function decode(reader, frame, width, height) {
  const scale = Math.min(1, 1024 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return reader(pixels.data, pixels.width, pixels.height)?.data;
}

export function Scanner({ address, onRead }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const video = useRef(null);
  const upload = useRef(null);

  useEffect(() => {
    if (!open) return;
    let stopped = false, stream, timer;
    const player = video.current;
    function stop() {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      player.srcObject = null;
    }
    function accept(text) {
      const value = text?.trim();
      if (!isAddress(value)) setError('Нужен QR-код с адресом Кирилика из 128 цифр.');
      else if (value === address) setError('Это ваш адрес. Выберите другого получателя.');
      else {
        stop();
        setOpen(false);
        onRead(value);
      }
    }
    async function start() {
      try {
        const { default: reader } = await import('jsqr');
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
        if (stopped) return stop();
        player.srcObject = stream;
        await player.play();
        function scan() {
          if (stopped) return;
          if (player.readyState >= 2 && player.videoWidth) {
            const text = decode(reader, player, player.videoWidth, player.videoHeight);
            if (text) accept(text);
          }
          if (!stopped) timer = setTimeout(scan, 240);
        }
        scan();
      } catch {
        if (!stopped) {
          stream?.getTracks().forEach(track => track.stop());
          setError('Камера недоступна. Проверьте разрешение и HTTPS или выберите изображение.');
        }
      }
    }
    async function fromFile(event) {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      try {
        const { default: reader } = await import('jsqr');
        const image = await createImageBitmap(file);
        try {
          if (!stopped) accept(decode(reader, image, image.width, image.height));
        } finally { image.close(); }
      } catch { if (!stopped) setError('Не удалось прочитать изображение. Попробуйте другой файл.'); }
    }
    const file = upload.current;
    file.addEventListener('change', fromFile);
    start();
    return () => { stop(); file.removeEventListener('change', fromFile); };
  }, [open, address, onRead]);

  return <>
    <button className="button" type="button" aria-expanded={open} onClick={() => { setError(''); setOpen(!open); }}>
      <Icon name="scan" />{open ? 'Закрыть сканер' : 'Сканировать QR-код'}
    </button>
    {open && <div className="scanner">
      <video muted playsInline ref={video} aria-label="Наведите камеру на QR-код" />
      {error && <div className="search-error" role="status">{error}</div>}
      <label className="field">QR-код из галереи<input ref={upload} type="file" accept="image/*" /></label>
    </div>}
  </>;
}
