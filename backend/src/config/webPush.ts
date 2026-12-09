import webpush from 'web-push';
import { env, isWebPushConfigured } from './env';

let initialized = false;

export function getWebPush() {
  if (!isWebPushConfigured()) {
    return null;
  }
  if (!initialized) {
    webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
    initialized = true;
  }
  return webpush;
}
