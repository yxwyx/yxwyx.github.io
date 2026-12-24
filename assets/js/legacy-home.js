// Bookmarks shared before the writing homepage used the root as the terminal.
(function () {
  'use strict';
  function followBookmark() {
    var hash = window.location.hash;
    var params = new URLSearchParams(window.location.search);
    var essay = /^#writing\/([a-z0-9-]+)$/.exec(hash);
    if (essay) {
      window.location.replace(new URL('musings/' + essay[1] + '/', document.baseURI));
      return;
    }
    if (/^#(?:(?:about|contact|teaching|news|guestbook)$|(?:paper|research|talk|search|writing)\/)/.test(hash) ||
        params.has('read') || ['games', 'snake', 'tank', 'drift', 'relay'].includes(params.get('play'))) {
      var terminal = new URL(document.getElementById('terminal-link').href);
      terminal.search = window.location.search;
      terminal.hash = hash;
      window.location.replace(terminal);
    }
  }
  followBookmark();
  window.addEventListener('hashchange', followBookmark);
}());
