// Keeps a copy of the app on the device so it opens without the internet.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
