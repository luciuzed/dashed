const maxFileSize = 64 * 1024 * 1024;
const maxStoredSize = 4 * 1024 * 1024;
const maxSide = 2048;

export const imageFileTypes = '.png,.jpg,.jpeg,.webp,.avif,.gif,.bmp';

export async function prepareImage(file: File) {
  if (file.size > maxFileSize) throw new Error('Choose an image smaller than 64 MB.');

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Dashed could not read that image. Try a PNG, JPEG, or WebP.');
  });
  const { width, height } = bitmap;
  try {
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Dashed could not prepare the image.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let source = canvas.toDataURL('image/webp', 0.88);
    if (source.length > maxStoredSize) source = canvas.toDataURL('image/webp', 0.72);
    if (!source.startsWith('data:image/webp;base64,') || source.length > maxStoredSize) {
      throw new Error('Dashed could not prepare the image. Try a smaller file.');
    }
    return { width, height, image: { name: file.name.trim() || 'Image', source, cropped: false } };
  } finally {
    bitmap.close();
  }
}
