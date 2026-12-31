// Shows the Install button only in browsers that can install with one tap (Chrome and Edge, not Safari or Firefox).
(() => {
const button = document.getElementById('install');
let ask = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; button.hidden = false; });
addEventListener('appinstalled', () => { ask = null; button.hidden = true; });
button.addEventListener('click', () => {
  if (!ask) return;
  ask.prompt();
  ask = null; // the browser allows one prompt for each event
  button.hidden = true;
});
})();
