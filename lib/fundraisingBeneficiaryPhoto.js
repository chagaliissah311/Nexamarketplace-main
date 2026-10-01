import imagekit from "@/configs/imageKit";

export async function verifyBeneficiaryPhoto(ownerId, fileId) {
  const file = await imagekit.getFileDetails(fileId);
  const folder = `/fundraising/beneficiaries/${ownerId}/`;
  // Trust provider metadata, not the browser's claimed MIME type or URL.
  if (!file.filePath?.startsWith(folder) || file.fileType !== "image" || file.isPrivateFile
    || !Number.isSafeInteger(file.size) || file.size <= 0 || file.size > 5 * 1024 * 1024
    || !/\.(jpe?g|png|webp)$/i.test(file.filePath)) throw new Error("INVALID_BENEFICIARY_PHOTO");
  const url = new URL(file.url);
  if (url.protocol !== "https:" || url.hostname !== "ik.imagekit.io") throw new Error("INVALID_BENEFICIARY_PHOTO_URL");
  return url.href;
}
