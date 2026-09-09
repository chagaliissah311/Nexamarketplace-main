// Accept only private, user-scoped images confirmed by the storage service.
export async function validateStoreIdentityPhotos(input, userId, getFileDetails) {
  const photos = {};
  for (const kind of ["face", "front", "back"]) {
    const photo = input?.[kind];
    if (!photo || typeof photo.fileId !== "string" || typeof photo.filePath !== "string"
      || !photo.fileId || photo.fileId.length > 200
      || !photo.filePath.startsWith(`/verification-documents/${userId}/`)
      || photo.filePath.length > 1000 || photo.filePath.includes("..")) {
      throw new Error("A camera face photo and both ID photos are required");
    }
    const file = await getFileDetails(photo.fileId);
    if (file.isPrivateFile !== true || file.filePath !== photo.filePath
      || file.fileType !== "image" || !/\.(jpe?g|png|webp)$/i.test(file.name || "")
      || !Number.isFinite(file.size) || file.size <= 0 || file.size > 5 * 1024 * 1024) {
      throw new Error("Identity photos must be private JPG, PNG or WebP images up to 5 MB");
    }
    photos[kind] = { fileId: photo.fileId, filePath: photo.filePath };
  }
  if (new Set(Object.values(photos).map(photo => photo.fileId)).size !== 3) {
    throw new Error("Provide separate face, ID front and ID back photos");
  }
  return photos;
}
