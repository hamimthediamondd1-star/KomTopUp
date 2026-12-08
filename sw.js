// Kom TopUp — ন্যূনতম Service Worker, শুধু PWA ইনস্টলযোগ্য করার জন্য।
// সবকিছু সরাসরি নেটওয়ার্ক থেকে আনে (অফলাইন ক্যাশিং ইচ্ছাকৃতভাবে বাদ রাখা হয়েছে,
// যাতে ওয়ালেট ব্যালেন্স/দাম সবসময় সর্বশেষ দেখা যায়)।

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  event.respondWith(fetch(event.request));
});
