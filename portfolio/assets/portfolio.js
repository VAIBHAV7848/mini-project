(function () {
  'use strict';

  var sidebar = document.getElementById('portfolio-sidebar');
  var mainEl = document.getElementById('main-content');
  var toggleBtn = document.getElementById('sidebar-toggle');
  var closeBtn = document.getElementById('sidebar-close');
  var backdrop = document.getElementById('sidebar-backdrop');
  var announcer = document.getElementById('a11y-announcer');
  var plainToggle = document.getElementById('copy-plain-mode');
  var flashTimers = typeof WeakMap === 'function' ? new WeakMap() : null;

  function announce(msg) {
    if (announcer) {
      announcer.textContent = '';
      window.setTimeout(function () {
        announcer.textContent = msg;
      }, 20);
    }
  }

  function openSidebar() {
    if (!sidebar) return;
    sidebar.classList.add('is-open');
    if (backdrop) backdrop.hidden = false;
    if (mainEl && 'inert' in mainEl) mainEl.inert = true;
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'true');
    if (closeBtn) closeBtn.focus();
  }

  function closeSidebar() {
    if (!sidebar) return;
    sidebar.classList.remove('is-open');
    if (backdrop) backdrop.hidden = true;
    if (mainEl && 'inert' in mainEl) mainEl.inert = false;
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', openSidebar);
  }
  if (closeBtn) {
    closeBtn.addEventListener('click', function () {
      closeSidebar();
      if (toggleBtn) toggleBtn.focus();
    });
  }
  if (backdrop) {
    backdrop.addEventListener('click', function () {
      closeSidebar();
      if (toggleBtn) toggleBtn.focus();
    });
  }

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && sidebar && sidebar.classList.contains('is-open')) {
      closeSidebar();
      if (toggleBtn) toggleBtn.focus();
    }
  });

  if (sidebar) {
    var navLinks = sidebar.querySelectorAll('a[href]');
    navLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        if (window.innerWidth < 960) {
          closeSidebar();
        }
      });
    });
  }

  document.querySelectorAll('.js-print-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      window.print();
    });
  });

  function sanitizeNodeForGoogleSites(rootNode) {
    var clone = rootNode.cloneNode(true);

    clone.querySelectorAll('[data-no-copy], .anchor-link, button, svg, caption.sr-only, .sr-only').forEach(function (el) {
      el.remove();
    });

    clone.querySelectorAll('.table-scroll').forEach(function (wrapper) {
      var tbl = wrapper.querySelector('table');
      if (tbl && wrapper.parentNode) {
        wrapper.parentNode.replaceChild(tbl, wrapper);
      }
    });

    clone.querySelectorAll('.diagram-figure').forEach(function (fig) {
      var pre = fig.querySelector('pre');
      if (pre && fig.parentNode) {
        fig.parentNode.replaceChild(pre, fig);
      }
    });

    clone.querySelectorAll('*').forEach(function (el) {
      el.removeAttribute('class');
      el.removeAttribute('id');
      el.removeAttribute('tabindex');
      el.removeAttribute('role');
      el.removeAttribute('aria-label');
      el.removeAttribute('aria-labelledby');
    });

    clone.querySelectorAll('table').forEach(function (t) {
      t.setAttribute('style', 'border-collapse: collapse; width: 100%; margin: 10px 0;');
    });
    clone.querySelectorAll('th').forEach(function (th) {
      th.setAttribute('style', 'border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; background-color: #f1f5f9; font-weight: 600;');
    });
    clone.querySelectorAll('td').forEach(function (td) {
      td.setAttribute('style', 'border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; vertical-align: top;');
    });
    clone.querySelectorAll('blockquote').forEach(function (bq) {
      bq.setAttribute('style', 'border-left: 3px solid #1d4ed8; padding-left: 12px; margin: 10px 0;');
    });
    clone.querySelectorAll('pre').forEach(function (pre) {
      pre.setAttribute('style', 'font-family: monospace; background-color: #f8fafc; color: #0f172a; padding: 10px; border: 1px solid #e2e8f0; white-space: pre-wrap;');
    });

    return clone;
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function serializeBlockText(node, chunks) {
    if (node.nodeType === 3) {
      chunks.push(node.nodeValue);
      return;
    }
    if (node.nodeType !== 1) return;

    var tag = node.tagName;
    if (tag === 'BR') {
      chunks.push('\n');
      return;
    }
    if (tag === 'PRE') {
      chunks.push('\n' + (node.textContent || '') + '\n\n');
      return;
    }
    if (tag === 'TABLE') {
      chunks.push('\n');
      node.querySelectorAll('tr').forEach(function (tr) {
        var cells = [];
        tr.querySelectorAll('th, td').forEach(function (cell) {
          cells.push((cell.textContent || '').replace(/\s+/g, ' ').trim());
        });
        chunks.push(cells.join(' | ') + '\n');
      });
      chunks.push('\n');
      return;
    }
    if (tag === 'LI') {
      chunks.push('\n- ');
      Array.prototype.forEach.call(node.childNodes, function (c) {
        serializeBlockText(c, chunks);
      });
      return;
    }

    var isBlock = /^(H[1-6]|P|DIV|BLOCKQUOTE|UL|OL|SECTION)$/.test(tag);
    if (isBlock) chunks.push('\n');
    Array.prototype.forEach.call(node.childNodes, function (c) {
      serializeBlockText(c, chunks);
    });
    if (isBlock) chunks.push('\n');
  }

  function buildPlainText(el) {
    var chunks = [];
    serializeBlockText(el, chunks);
    return chunks
      .join('')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function fallbackCopyHtml(htmlString) {
    var host = document.createElement('div');
    host.setAttribute('contenteditable', 'true');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '0';
    host.style.opacity = '0';
    host.innerHTML = htmlString;
    document.body.appendChild(host);

    var selection = window.getSelection();
    var previousRanges = [];
    if (selection) {
      for (var i = 0; i < selection.rangeCount; i++) {
        previousRanges.push(selection.getRangeAt(i));
      }
      var range = document.createRange();
      range.selectNodeContents(host);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_err) {
      ok = false;
    }

    if (selection) {
      selection.removeAllRanges();
      previousRanges.forEach(function (r) {
        selection.addRange(r);
      });
    }
    document.body.removeChild(host);
    return ok;
  }

  function fallbackCopyPlain(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_err) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  async function copyPayload(htmlString, plainString) {
    var plainOnly = plainToggle && plainToggle.checked;

    if (plainOnly) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(plainString);
          return true;
        } catch (_err) {}
      }
      return fallbackCopyPlain(plainString);
    }

    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      try {
        var item = new window.ClipboardItem({
          'text/html': new Blob([htmlString], { type: 'text/html' }),
          'text/plain': new Blob([plainString], { type: 'text/plain' })
        });
        await navigator.clipboard.write([item]);
        return true;
      } catch (_err) {}
    }

    if (fallbackCopyHtml(htmlString)) {
      return true;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(plainString);
        return true;
      } catch (_err2) {}
    }

    return fallbackCopyPlain(plainString);
  }

  function flashButton(btn, labelEl, ok, announcement) {
    var targetLabel = labelEl || btn;
    if (!btn.dataset.originalLabel) {
      btn.dataset.originalLabel = targetLabel.textContent;
    }
    if (flashTimers && flashTimers.has(btn)) {
      window.clearTimeout(flashTimers.get(btn));
    }

    if (ok) {
      btn.classList.add('is-copied');
      targetLabel.textContent = 'Copied \u2713';
      announce(announcement);
    } else {
      targetLabel.textContent = 'Copy failed \u2014 select manually';
      announce('Copy failed. Please select and copy manually.');
    }

    var tid = window.setTimeout(function () {
      btn.classList.remove('is-copied');
      targetLabel.textContent = btn.dataset.originalLabel || 'Copy for Google Sites';
      if (flashTimers) flashTimers.delete(btn);
    }, 2000);
    if (flashTimers) flashTimers.set(btn, tid);
  }

  document.querySelectorAll('.js-copy-section').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      var targetId = btn.getAttribute('data-target');
      var title = btn.getAttribute('data-title') || 'Section';
      var bodyEl = targetId ? document.getElementById(targetId) : null;
      if (!bodyEl) return;

      var sanitized = sanitizeNodeForGoogleSites(bodyEl);
      var htmlPayload = '<h2>' + escapeHtml(title) + '</h2>' + sanitized.innerHTML;
      var plainPayload = title + '\n\n' + buildPlainText(sanitized);

      var labelEl = btn.querySelector('.btn-label') || btn;
      var ok = await copyPayload(htmlPayload, plainPayload);
      flashButton(btn, labelEl, ok, 'Copied ' + title + ' for Google Sites.');
    });
  });

  var copyAllBtn = document.getElementById('copy-all-btn');
  if (copyAllBtn) {
    copyAllBtn.addEventListener('click', async function () {
      var pageTitleEl = document.querySelector('.page-header h1');
      var pageTitle = pageTitleEl ? pageTitleEl.textContent.trim() : document.title;
      var htmlParts = ['<h1>' + escapeHtml(pageTitle) + '</h1>'];
      var plainParts = [pageTitle];

      document.querySelectorAll('.portfolio-section').forEach(function (sec) {
        var heading = sec.querySelector('.section-title-wrap h2');
        var bodyEl = sec.querySelector('.section-content');
        if (!bodyEl) return;
        var titleText = heading ? heading.textContent.trim() : '';
        var sanitized = sanitizeNodeForGoogleSites(bodyEl);
        if (titleText) {
          htmlParts.push('<h2>' + escapeHtml(titleText) + '</h2>');
          plainParts.push('\n' + titleText);
        }
        htmlParts.push(sanitized.innerHTML);
        plainParts.push(buildPlainText(sanitized));
      });

      var labelEl = copyAllBtn.querySelector('.btn-label') || copyAllBtn;
      var ok = await copyPayload(htmlParts.join('\n'), plainParts.join('\n\n'));
      flashButton(copyAllBtn, labelEl, ok, 'Copied all sections of ' + pageTitle + ' for Google Sites.');
    });
  }

  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc-link'));
  var sections = Array.prototype.slice.call(document.querySelectorAll('.portfolio-section[id]'));
  if ('IntersectionObserver' in window && tocLinks.length && sections.length) {
    var linkById = {};
    tocLinks.forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if (href.charAt(0) === '#') {
        linkById[href.slice(1)] = a;
      }
    });

    var observer = new window.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          tocLinks.forEach(function (l) { l.classList.remove('is-active'); });
          var activeLink = linkById[entry.target.id];
          if (activeLink) activeLink.classList.add('is-active');
        }
      });
    }, { rootMargin: '-15% 0px -70% 0px', threshold: 0.01 });

    sections.forEach(function (sec) { observer.observe(sec); });
  }
})();
