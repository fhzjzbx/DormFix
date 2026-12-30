export async function preparePhoto(file: File): Promise<File> {
  const limit = 5 * 1024 * 1024;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw new Error("请选择 PNG、JPEG 或 WebP 图片");
  if (!file.size) throw new Error("图片为空");
  if (file.size <= limit) return file;
  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    image.src = url;
    await image.decode();
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    for (const edge of [3072, 2400, 1920, 1280]) {
      const scale = Math.min(1, edge / longest);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.88),
      );
      if (blob?.size && blob.type === "image/jpeg" && blob.size <= limit)
        return new File([blob], file.name.replace(/\.[^.]+$/, "") + "-压缩.jpg", {
          type: blob.type,
        });
    }
    throw new Error();
  } catch {
    throw new Error("图片压缩失败，请重新拍照或选择较小的图片");
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
