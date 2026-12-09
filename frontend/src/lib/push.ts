import { apiFetch } from './api';

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIosSafariNotInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}

export function base64UrlToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  return reg;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return null;
  return reg.pushManager.getSubscription();
}

export async function subscribeWebPush(deviceLabel?: string): Promise<PushSubscription> {
  if (!isPushSupported()) {
    throw new Error('เบราว์เซอร์นี้ยังไม่รองรับ Web Push Notification');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('คุณยังไม่ได้อนุญาตการแจ้งเตือน กรุณาเปิดสิทธิ์แจ้งเตือนในการตั้งค่าเบราว์เซอร์');
  }

  const reg = await registerServiceWorker();
  if (!reg) {
    throw new Error('ไม่สามารถลงทะเบียน Service Worker ได้');
  }

  let vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
  if (!vapidKey) {
    const res = await apiFetch<{ configured: boolean; publicKey: string | null }>(
      '/api/push/vapid-public-key',
      { requireAuth: false }
    );
    vapidKey = res.publicKey || '';
  }

  if (!vapidKey) {
    throw new Error('เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า VAPID Public Key');
  }

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToUint8Array(vapidKey),
    });
  }

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('ไม่สามารถอ่านข้อมูล Push Subscription จากเบราว์เซอร์ได้');
  }

  await apiFetch('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      },
      deviceLabel: deviceLabel || navigator.platform || 'Web Browser',
    }),
  });

  return subscription;
}

export async function unsubscribeWebPush(): Promise<void> {
  const sub = await getCurrentPushSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  await apiFetch('/api/push/subscribe', {
    method: 'DELETE',
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined);
}
