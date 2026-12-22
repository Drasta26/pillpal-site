// Beta code (owner, 22 Dec): opening PillPal asks for today's date as ddmmyy, the same code as on bimuti.com.
// A light gate for testers, not a password: it is checked on the device and nothing is sent.
// It only covers the page. It never reads, changes or removes saved medicines.
(function () {
  'use strict';
  var PASS_KEY = 'pillpal.betaOpen'; // sessionStorage: asked again each time the app is opened, not on a refresh

  function ddmmyy(timeZone) {
    var opts = { day: '2-digit', month: '2-digit', year: '2-digit' };
    if (timeZone) opts.timeZone = timeZone;
    var parts = {};
    new Intl.DateTimeFormat('en-GB', opts).formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    return parts.day + parts.month + parts.year;
  }
  function right(code) { return /^\d{6}$/.test(code) && (code === ddmmyy('Europe/London') || code === ddmmyy()); }
  function remember() { try { sessionStorage.setItem(PASS_KEY, '1'); } catch (e) { /* storage unavailable: asked again after a refresh */ } }
  function remembered() { try { return sessionStorage.getItem(PASS_KEY) === '1'; } catch (e) { return false; } }

  // bimuti.com passes on the code already typed there (#beta=ddmmyy), so nobody types it twice
  var passed = /^#beta=(\d{6})$/.exec(location.hash);
  if (passed) {
    history.replaceState(null, '', location.pathname + location.search);
    if (right(passed[1])) { remember(); return; }
  }
  if (remembered()) return;

  var root = document.documentElement;
  root.classList.add('beta-locked');
  document.addEventListener('DOMContentLoaded', function () {
    var box = document.createElement('div');
    box.id = 'beta-gate';
    box.innerHTML = '<form novalidate><img src="assets/icon-192.png" alt="" width="64" height="64">' +
      '<h1>PillPal beta</h1><p id="beta-help">Enter today\'s 6-digit beta code.</p>' +
      '<input type="text" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="Beta code" aria-describedby="beta-help beta-message">' +
      '<p id="beta-message" role="alert"></p><button type="submit">Open PillPal</button>' +
      '<p class="beta-small">Medicines you have saved stay safe on this device.</p>' +
      '<p class="beta-small">No code? <a href="mailto:drasta@bimuti.com?subject=PillPal">Email Drasta</a></p>' +
      '<p class="beta-small">Urgent help: <a href="tel:111">NHS 111</a> or <a href="tel:999">999</a></p></form>';
    document.body.appendChild(box);
    var input = box.querySelector('input');
    var message = box.querySelector('#beta-message');
    input.focus();
    input.addEventListener('input', function () {
      input.value = input.value.replace(/\D/g, '').slice(0, 6);
      message.textContent = '';
      input.removeAttribute('aria-invalid');
    });
    box.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (right(input.value)) {
        remember();
        box.remove();
        root.classList.remove('beta-locked');
        var main = document.getElementById('main');
        if (main) main.focus();
        return;
      }
      input.setAttribute('aria-invalid', 'true');
      message.textContent = input.value.length < 6 ? 'Please enter all 6 digits.' : 'That code is not right. Please try again.';
      input.select();
    });
  });
})();
