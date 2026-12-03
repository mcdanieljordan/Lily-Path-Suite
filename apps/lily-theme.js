/* Lily Path shared Light / Dark switch for the apps that show student names (Ribbit Rabbit, Leader Locator).
   One choice for all of them: saved as 'lily-mode' in this browser. Every app opens from the same web address,
   so flipping it in one app flips the others too (open ones update right away).
   Sets <html data-lily-mode="light|dark">; each app styles its own light look from that.
   Leader Locator carries an inline copy of this file inside its bundle; keep the two in step. */
(function () {
  if (window.LilyTheme) return;
  var K = 'lily-mode', subs = [], btn = null;
  function get() { try { return localStorage.getItem(K) === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; } }
  function apply() {
    var m = get();
    document.documentElement.setAttribute('data-lily-mode', m);
    if (btn) { btn.textContent = m === 'light' ? '\u{1F319} Dark' : '☀️ Light'; btn.title = m === 'light' ? 'Switch to dark mode' : 'Switch to light (white) mode'; }
    subs.forEach(function (f) { try { f(m); } catch (e) {} });
  }
  function set(m) { try { localStorage.setItem(K, m === 'light' ? 'light' : 'dark'); } catch (e) {} apply(); }
  function addButton() {
    if (btn || !document.body) return;
    btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'lilyModeBtn';
    btn.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483000;padding:6px 12px;border-radius:999px;border:1.5px solid rgba(128,128,160,.55);background:rgba(30,24,60,.85);color:#fff;font:700 12px/1.2 system-ui,sans-serif;cursor:pointer;opacity:.75;box-shadow:0 2px 8px rgba(0,0,0,.25)';
    btn.onmouseenter = function () { btn.style.opacity = '1'; }; btn.onmouseleave = function () { btn.style.opacity = '.75'; };
    btn.onclick = function () { set(get() === 'light' ? 'dark' : 'light'); };
    document.body.appendChild(btn); apply();
  }
  window.LilyTheme = { get: get, set: set, onChange: function (f) { subs.push(f); try { f(get()); } catch (e) {} } };
  window.addEventListener('storage', function (e) { if (e.key === K) apply(); });
  apply();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton); else addButton();
})();
