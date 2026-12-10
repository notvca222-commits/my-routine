import { apiFetch } from './api';
import { isLocalPreviewActive } from './previewMock';
import { isSupabaseConfigured } from './supabase';

export interface NotificationDiagnostics {
  isSecureContext: boolean;
  origin: string;
  hasNotificationApi: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  permission: NotificationPermission | 'unsupported';
  iosNeedsInstall: boolean;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'Notification' in window
  );
}

export function isIosSafariNotInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}

export function getNotificationDiagnostics(): NotificationDiagnostics {
  if (typeof window === 'undefined') {
    return {
      isSecureContext: true,
      origin: '',
      hasNotificationApi: false,
      hasServiceWorker: false,
      hasPushManager: false,
      permission: 'unsupported',
      iosNeedsInstall: false,
    };
  }

  const hasNotificationApi = 'Notification' in window;
  return {
    isSecureContext: window.isSecureContext,
    origin: window.location.origin,
    hasNotificationApi,
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: 'PushManager' in window,
    permission: hasNotificationApi ? Notification.permission : 'unsupported',
    iosNeedsInstall: isIosSafariNotInstalled(),
  };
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
  if (typeof window === 'undefined' || !window.isSecureContext || !('serviceWorker' in navigator)) {
    return null;
  }
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  return reg;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported() || !('PushManager' in window)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return null;
  return reg.pushManager.getSubscription();
}

/**
 * Fires a REAL OS/Browser system notification via ServiceWorker (works on Desktop & Android/PWA),
 * with direct Notification API fallback on Desktop.
 */
export async function fireLocalDeviceNotification(params: {
  title: string;
  body: string;
  url?: string;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับการแสดงการแจ้งเตือน');
  }
  if (!window.isSecureContext) {
    throw new Error(
      `เบราว์เซอร์บล็อกการแจ้งเตือนบน ${window.location.origin} — กรุณาเปิดผ่าน http://localhost:3000 หรือ HTTPS`
    );
  }

  let perm = Notification.permission;
  if (perm === 'default') {
    perm = await Notification.requestPermission();
  }
  if (perm !== 'granted') {
    throw new Error(
      'สิทธิ์การแจ้งเตือนถูกปิดกั้น กรุณากดไอคอนรูปกุญแจข้างช่อง URL แล้วเปลี่ยน Notifications เป็น "อนุญาต (Allow)"'
    );
  }

  // Prefer Service Worker showNotification (works on both Desktop and Android Chrome!)
  const reg = await registerServiceWorker().catch(() => null);
  if (reg && typeof reg.showNotification === 'function') {
    await reg.showNotification(params.title, {
      body: params.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `my-routine-test-${Date.now()}`,
      data: { url: params.url || '/today' },
    });
    return;
  }

  // Fallback for desktop browsers without active SW
  new Notification(params.title, {
    body: params.body,
    icon: '/icons/icon-192.png',
  });
}

export interface SubscribeResult {
  mode: 'web-push' | 'local-only';
  message: string;
}

export async function subscribeWebPush(deviceLabel?: string): Promise<SubscribeResult> {
  if (typeof window === 'undefined') {
    throw new Error('ไม่สามารถเรียกใช้งานนอกเบราว์เซอร์ได้');
  }

  if (!window.isSecureContext) {
    throw new Error(
      `ติดข้อจำกัดความปลอดภัย (HTTP ไม่ใช่ Secure Context): เปิดผ่าน ${window.location.origin} ไม่สามารถขอสิทธิ์แจ้งเตือนได้ กรุณาเปิดผ่าน http://localhost:3000 (หรือ HTTPS หลัง Deploy)`
    );
  }

  if (!('Notification' in window)) {
    throw new Error(
      isIosSafariNotInstalled()
        ? 'บน iPhone/iPad ต้องกดแชร์ → "เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)" แล้วเปิดจากไอคอนหน้าจอโฮมก่อนครับ'
        : 'เบราว์เซอร์นี้ยังไม่รองรับการแจ้งเตือน'
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      'สิทธิ์การแจ้งเตือนถูกปฏิเสธ กรุณาคลิกไอคอนข้างช่อง URL ด้านบน → อนุญาต Notifications แล้วลองกดใหม่ครับ'
    );
  }

  const reg = await registerServiceWorker().catch(() => null);

  // In unconfigured local preview mode, enable device notifications immediately without requiring DB push subscription
  if (!isSupabaseConfigured() && isLocalPreviewActive()) {
    await apiFetch('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: `https://local.preview/device/${Date.now()}`,
        keys: { p256dh: 'local-preview', auth: 'local-preview' },
        deviceLabel: deviceLabel || navigator.platform || 'Local Browser',
      }),
    });
    return {
      mode: 'local-only',
      message: 'เปิดรับแจ้งเตือนบนเครื่องนี้สำเร็จ! ลองกดปุ่ม "ส่งแจ้งเตือนทดสอบ" ได้เลย',
    };
  }

  // Real Production Web Push flow with graceful local fallback if PushManager is blocked by firewall/Brave
  try {
    if (!reg || !('PushManager' in window)) {
      throw new Error('PushManager unavailable');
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
      throw new Error('ยังไม่ได้ตั้งค่า VAPID Public Key');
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
      throw new Error('ไม่สามารถอ่านข้อมูล Push Subscription ได้');
    }

    await apiFetch('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
        deviceLabel: deviceLabel || navigator.platform || 'Web Browser',
      }),
    });

    return {
      mode: 'web-push',
      message: 'เปิดรับ Web Push แจ้งเตือนพื้นหลังบนเครื่องนี้สำเร็จแล้ว!',
    };
  } catch (err) {
    console.warn('Background PushManager fallback to local notifications:', err);
    return {
      mode: 'local-only',
      message:
        'อนุญาตแจ้งเตือนบนเครื่องแล้ว (โหมดทดสอบในเครื่อง — หมายเหตุ: บางเบราว์เซอร์เช่น Brave ต้องเปิด Google Services for Push Messaging เพื่อรับ Push ตอนปิดแท็บ)',
    };
  }
}

export async function unsubscribeWebPush(): Promise<void> {
  const sub = await getCurrentPushSubscription().catch(() => null);
  if (sub) {
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    await apiFetch('/api/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    }).catch(() => undefined);
    return;
  }

  if (!isSupabaseConfigured() && isLocalPreviewActive()) {
    await apiFetch('/api/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint: 'local-preview' }),
    }).catch(() => undefined);
  }
}
