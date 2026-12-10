/**
 * Center-crops and compresses any chosen image into a tiny 128x128 circular-ready
 * Data URL (~8-20 KB) so it stores directly in PostgreSQL Free Tier with zero storage cost.
 */
export async function compressAvatarFile(file: File): Promise<{
  dataUrl: string;
  sizeKb: number;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP) เท่านั้น');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('ไฟล์รูปต้นฉบับใหญ่เกิน 10 MB กรุณาเลือกรูปที่เล็กลง');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้'));
      el.src = objectUrl;
    });

    const targetSize = 128;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('เบราว์เซอร์ไม่รองรับการย่อขนาดรูปภาพ');

    // Center-crop square
    const minSide = Math.min(img.width, img.height);
    const sx = Math.floor((img.width - minSide) / 2);
    const sy = Math.floor((img.height - minSide) / 2);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

    // Try WebP first (smallest size), fallback to JPEG
    let dataUrl = canvas.toDataURL('image/webp', 0.78);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    }

    // Extra compression fallback if still > 60KB
    if (dataUrl.length > 80_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.6);
    }

    const sizeKb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
    return { dataUrl, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Ultra-lightweight compressor for optional slip / encouragement photos.
 * Scales proportionally to max 280px (~12-30 KB WebP/JPEG) so it uses minimal
 * PostgreSQL Free Tier space while remaining crisp inside the small square preview.
 */
export async function compressSupportImageFile(file: File): Promise<{
  dataUrl: string;
  sizeKb: number;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP) เท่านั้น');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('ไฟล์รูปต้นฉบับใหญ่เกิน 12 MB กรุณาเลือกรูปที่เล็กลง');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้'));
      el.src = objectUrl;
    });

    const render = (maxSide: number, quality: number) => {
      const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('เบราว์เซอร์ไม่รองรับการย่อขนาดรูปภาพ');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);

      let url = canvas.toDataURL('image/webp', quality);
      if (!url.startsWith('data:image/webp')) {
        url = canvas.toDataURL('image/jpeg', quality);
      }
      return url;
    };

    let dataUrl = render(280, 0.68);
    if (dataUrl.length > 55_000) {
      dataUrl = render(240, 0.52);
    }
    if (dataUrl.length > 80_000) {
      dataUrl = render(200, 0.42);
    }

    const sizeKb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
    return { dataUrl, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
