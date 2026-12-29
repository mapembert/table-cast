// Loaded first by the player, TV and DM pages. In a frame of the test page's "Try it" tab, this page plays one device of many:
// it gets its own part of localStorage, so two phones in one browser are two players. Anywhere else this does nothing.
(function () {
  'use strict';
  const m = window.top !== window && /^tc-device-([a-z0-9]{1,12})$/.exec(window.name); if (!m) return; // a frame keeps its name when it goes to another page
  let real; try { real = window.localStorage; } catch { return; }
  const pre = `tc-dev.${m[1]}.`, P = Storage.prototype;
  for (const f of ['getItem', 'setItem', 'removeItem']) { const was = P[f]; P[f] = function (k, ...a) { return was.call(this, this === real ? pre + k : k, ...a); }; }
  document.documentElement.append(Object.assign(document.createElement('style'), { textContent: '* { scrollbar-width: none !important; } ::-webkit-scrollbar { display: none; }' })); // phones and tablets show no scroll bars
})();
