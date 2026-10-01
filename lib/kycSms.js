import { sendSmsMessage } from "./smsProvider.js";

export async function sendKycPhoneVerificationCode(phone, code) {
  return sendSmsMessage({ to: phone, message: `Your NexaAfriqa verification code is ${code}. It expires in 10 minutes.` });
}