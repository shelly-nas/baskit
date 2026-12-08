/**
 * Web Push on this device: the browser's permission and subscription, and
 * telling the Baskit server about it. The service worker (public/sw.js)
 * shows the notifications.
 */
import { api } from "./api";

export type PushState =
  /** The browser has no Web Push (on iPhone: only once Baskit is on the Home Screen). */
  | "unsupported"
  /** The user said no; only the browser's site settings can undo that. */
  | "denied"
  | "off"
  | "on";

export const pushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

/** The application server key in the form the browser wants. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const text = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(text.length));
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

/** On when this device has a subscription; it is sent again, so the server knows it belongs to this user. */
export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const existing = await navigator.serviceWorker.getRegistration("/");
  const subscription = await existing?.pushManager.getSubscription();
  if (!subscription || Notification.permission !== "granted") return "off";
  await api("POST", "notifications/devices", subscription.toJSON());
  return "on";
}

/** Asks for permission (needs a tap) and subscribes this device. */
export async function turnOn(publicKey: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await registration();
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  await api("POST", "notifications/devices", subscription.toJSON());
  return "on";
}

/** Stops notifications on this device, for this user. */
export async function turnOff(): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return;
  await api("DELETE", "notifications/devices", { endpoint: subscription.endpoint }).catch(() => undefined);
  await subscription.unsubscribe();
}

/**
 * On sign-out: this device stops getting the user's notifications. Only the
 * browser's subscription ends (the token is gone already); the server
 * forgets the device when the push service answers that it is gone.
 */
export async function unsubscribeHere(): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  await (await reg?.pushManager.getSubscription())?.unsubscribe();
}
