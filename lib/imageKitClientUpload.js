const IMAGEKIT_UPLOAD_ORIGIN = "https://upload.imagekit.io";
let uploadAuthPromise = null;

async function getUploadAuth() {
  if (!uploadAuthPromise) {
    uploadAuthPromise = fetch("/api/store/upload-auth", {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
    }).then(async (response) => {
      const auth = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(auth.error || "Could not authorize the upload");
      if (!auth.uploadEndpoint || !auth.publicKey || !auth.signature || !auth.expire || !auth.token) {
        throw new Error("Upload authorization response is incomplete");
      }
      return auth;
    }).catch((error) => {
      uploadAuthPromise = null;
      throw error;
    });
  }
  return uploadAuthPromise;
}

function safeFileName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "-");
}

export async function uploadToImageKit(file, folder, { privateFile = false } = {}) {
  if (!(file instanceof File)) throw new Error("Select a file to upload");

  const auth = await getUploadAuth();

  const uploadUrl = new URL(auth.uploadEndpoint);
  if (uploadUrl.origin !== IMAGEKIT_UPLOAD_ORIGIN || uploadUrl.protocol !== "https:") {
    throw new Error("Invalid upload endpoint");
  }

  const body = new FormData();
  body.append("file", file);
  body.append("fileName", `${crypto.randomUUID()}-${safeFileName(file.name)}`);
  body.append("publicKey", auth.publicKey);
  body.append("signature", auth.signature);
  body.append("expire", String(auth.expire));
  body.append("token", auth.token);
  body.append("folder", folder.startsWith("/") ? folder : `/${folder}`);
  body.append("useUniqueFileName", "true");
  body.append("isPrivateFile", String(privateFile));
  body.append("responseFields", "fileId,filePath,url,isPrivateFile");

  // Do not set Content-Type here. The browser must add the multipart boundary;
  // keeping this a plain multipart request also avoids unnecessary CORS headers.
  const response = await fetch(uploadUrl.href, { method: "POST", body });
  const result = await response.json().catch(() => ({}));

  if (!response.ok || !result.url) {
    throw new Error(result.message || result.error?.message || "File upload failed");
  }

  return result;
}
