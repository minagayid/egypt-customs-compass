'use strict';
/* Runs before the first paint, so a phone that chose the dark theme never shows
   the light one first. site.js owns the toggle; this only reads the choice. */
(function () {
  try {
    var saved = localStorage.getItem('atlas.theme');
    if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-theme', saved);
  } catch (e) {}
})();
