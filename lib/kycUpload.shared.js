// Keep relayed uploads below common serverless request-body limits, including
// multipart overhead. Existing stored documents can retain their original size.
export const KYC_RELAY_MAX_BYTES = 4 * 1024 * 1024;
export const KYC_RELAY_MAX_LABEL = "4 MB";
