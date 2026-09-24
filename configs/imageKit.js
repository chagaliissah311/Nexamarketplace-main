import ImageKit, { toFile } from "@imagekit/nodejs";

const missingEnv = !process.env.IMAGEKIT_PUBLIC_KEY || !process.env.IMAGEKIT_PRIVATE_KEY || !process.env.IMAGEKIT_URL_ENDPOINT;

const createFallbackClient = () => ({
  upload: async () => {
    throw new Error("ImageKit environment variables are not configured. Set IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, and IMAGEKIT_URL_ENDPOINT.");
  },
  url: () => {
    throw new Error("ImageKit environment variables are not configured. Set IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, and IMAGEKIT_URL_ENDPOINT.");
  },
});

const imagekit = missingEnv
  ? createFallbackClient()
  : (() => {
      const client = new ImageKit({ privateKey: process.env.IMAGEKIT_PRIVATE_KEY });
      const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT;
      return {
        upload: async (options) => client.files.upload({
          ...options,
          file: Buffer.isBuffer(options?.file)
            ? await toFile(options.file, options.fileName || "upload")
            : options?.file,
        }),
        deleteFile: (fileId) => client.files.delete(fileId),
        getFileDetails: (fileId) => client.files.get(fileId),
        getAuthenticationParameters: (...args) => client.helper.getAuthenticationParameters(...args),
        url: ({ path, expireSeconds, ...options }) => client.helper.buildSrc({
          ...options,
          src: path,
          urlEndpoint,
          ...(expireSeconds ? { expiresIn: expireSeconds } : {}),
        }),
      };
    })();

export default imagekit;
