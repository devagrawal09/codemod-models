import * as webpush from "web-push";
import { sendNotification as push, setVapidDetails as configureVapid } from "web-push";

export async function use(subscription: any, payload: any, publicKey: any, privateKey: any, p256dh: any, auth: any) {
  const keys = webpush.generateVAPIDKeys();
  webpush.setVapidDetails("mailto:ops@example.com", keys.publicKey, keys.privateKey);
  webpush.getVapidHeaders("https://push.example.net", "mailto:ops@example.com", publicKey, privateKey, "aes128gcm");
  webpush.encrypt(p256dh, auth, payload, "aes128gcm");
  webpush.generateRequestDetails(subscription, payload, { TTL: 60 });
  await webpush.sendNotification(subscription, payload, { vapidDetails: { subject: "mailto:ops@example.com", publicKey, privateKey } });
  webpush.setGCMAPIKey(null);
  configureVapid("https://example.com", publicKey, privateKey);
  await push(subscription, payload);
  return new webpush.WebPushError("failed", 400, {}, "", "https://push.example.net");
}
