// path: lib/donations/client.ts — เบราว์เซอร์ส่ง cookie ล็อกอินของระบบไปให้เอง
export const call = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, cache: "no-store", credentials: "same-origin" });
