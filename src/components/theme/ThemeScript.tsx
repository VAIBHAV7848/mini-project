import React from 'react';

/**
 * Blocking inline script in <head> to prevent Flash of Unstyled Content (FOUC).
 * Applies both light/dark polarity and active theme palette (defaults to 'atelier').
 */
export function ThemeScript() {
  const code = `
    (function() {
      try {
        var stored = localStorage.getItem('theme');
        var storedPalette = localStorage.getItem('themePalette');
        var validPalettes = ['atelier', 'emerald', 'amethyst', 'forge'];
        var palette = validPalettes.indexOf(storedPalette) !== -1 ? storedPalette : 'atelier';
        var isDark = stored === 'dark';
        var root = document.documentElement;

        root.classList.add('theme-preload');
        root.setAttribute('data-palette', palette);
        if (isDark) {
          root.classList.add('dark');
          root.classList.remove('light');
          root.style.colorScheme = 'dark';
        } else {
          root.classList.add('light');
          root.classList.remove('dark');
          root.style.colorScheme = 'light';
        }

        window.addEventListener('DOMContentLoaded', function() {
          requestAnimationFrame(function() {
            root.classList.remove('theme-preload');
          });
        });
      } catch (e) {}
    })();
  `;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
