import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);

test('client follows DSH theme tokens instead of a fixed light palette', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  for (const token of [
    '--dsw-alias-link',
    '--dsw-alias-state-business-tertiary',
    '--dsw-alias-state-success-primary',
    '--dsw-alias-state-error-primary',
    '--dsw-alias-state-warn-primary',
    '--dsw-alias-bg-layer-1',
    '--dsw-alias-label-primary',
  ]) {
    assert.match(source, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `missing ${token}`);
  }
  assert.doesNotMatch(source, /--dsw-alias-brand-primary/);
  assert.match(source, /color-mix\(in srgb/);
  assert.doesNotMatch(source, /prefers-color-scheme/);
  assert.match(source, /Support boundary: verified against the latest dsh-multiview only/);
  for (const retired of ['rgba(37, 99, 235', 'rgba(100, 116, 139', 'rgba(254, 226, 226', '#bbf7d0', '#fecaca', '#166534', '#b91c1c']) {
    assert.equal(source.includes(retired), false, `light-only color remains: ${retired}`);
  }
  assert.match(source, /cardTitle: 'Codex Advisor'/);
  assert.match(source, /function AdvisorMark/);
  assert.match(source, /CHATGPT_MARK_PATH/);
  assert.match(source, /flex: '0 0 var\(--pd-header-mark, 14px\)'/);
  assert.match(source, /width: 13,/);
  assert.match(source, /height: 13,/);
  assert.match(source, /viewBox: MARK_VIEWBOX/);
  assert.match(source, /translate\(2 2\) scale\(0\.833333\)/);
  assert.match(source, /strokeWidth: MARK_STROKE/);
  assert.match(source, /const MARK_SIZE = 12;/);
  assert.match(source, /const MARK_STROKE = 0\.9;/);
  assert.match(source, /fill: 'currentColor'/);
  assert.match(source, /const MARK_VIEWBOX = '0 0 24 24';/);
  assert.doesNotMatch(source, /CHATGPT_MARK_PARTS/);
  assert.doesNotMatch(source, /vectorEffect/);
  assert.match(source, /stroke: 'currentColor'/);
  assert.match(source, /fill: 'none'/);
  assert.match(source, /h\(AdvisorMark\)/);
  assert.match(source, /data-codex-advisor-card/);
  assert.match(source, /lineHeight: 1\.2,/);
  assert.match(source, /translateY\(-0\.15px\)/);
  // Geometry is delegated to dsh-panel-dock when it is present. The optional
  // dependency means no hand-measured right overlay, no stacking negotiation,
  // and no host ancestor tagging remain in the client.
  assert.match(source, /function AdvisorPanel/);
  assert.match(source, /function LeftFallback/);
  assert.match(source, /dock\.define\(\{/);
  assert.match(source, /id: PANEL_DOCK_ID/);
  assert.match(source, /side: 'left'/);
  assert.match(source, /height: 'auto'/);
  // panel-dock must never render narrower than the measured readable floor.
  assert.match(source, /minWidth: 260/);
  assert.match(source, /dock\.toggleSide\(PANEL_DOCK_ID\)/);
  assert.match(source, /dock\.getSide\(PANEL_DOCK_ID\)/);
  assert.match(source, /install-panel-dock/);
  assert.match(source, /installDockStrong/);
  assert.match(source, /data-codex-advisor-install-modal/);
  assert.doesNotMatch(source, /dsh-codex-advisor:position/);
  assert.doesNotMatch(source, /function RightDockSeat/);
  assert.doesNotMatch(source, /function measureRightDock/);
  assert.doesNotMatch(source, /data-ustc-quota-dock/);
  assert.doesNotMatch(source, /data-conversation-tabs/);
  assert.doesNotMatch(source, /widthHandle/);
  assert.doesNotMatch(source, /turnNavigation/);
  assert.doesNotMatch(source, /shell\.overlay/);
  assert.doesNotMatch(source, /document\.head/);
  assert.doesNotMatch(source, /FOOTER_LAYOUT_CSS/);
  assert.doesNotMatch(source, /data-codex-advisor-footer/);
  assert.doesNotMatch(source, /data-codex-advisor-mount/);
  // No panel positions itself. The only fixed elements left are dialog
  // overlays (update modal, install modal), which are not panels.
  assert.equal((source.match(/position: 'fixed'/g) ?? []).length, 2);
  assert.doesNotMatch(source, /useFallbackBox|fallbackBox/);
  // Quota is drawn as the answer box border, not a separate bar.
  assert.match(source, /function QuotaBorder/);
  assert.match(source, /function quotaArcPaths/);
  assert.match(source, /function AnswerBox/);
  assert.match(source, /data-codex-advisor-answer/);
  assert.match(source, /QUOTA_STOPS/);
  // The gauge has a 300-weight ramp for the dark theme and follows live switches.
  assert.match(source, /data-ds-dark-theme/);
  // Dock side follows subscribe() when the dock exposes it; the 1 Hz poll is only a
  // fallback and must not run while the window is hidden.
  assert.match(source, /dock\.subscribe\(apply\)/);
  assert.match(source, /document\.hidden/);
  assert.match(source, /function useDarkTheme/);
  assert.match(source, /pathLength: 1/);
  // Approval, stop, and model/effort controls.
  assert.match(source, /data-codex-advisor-approve/);
  assert.match(source, /data-codex-advisor-reject/);
  assert.match(source, /data-codex-advisor-stop/);
  assert.match(source, /data-codex-advisor-prefs/);
  assert.match(source, /plugins\/dsh-codex-advisor\/approval/);
  assert.match(source, /plugins\/dsh-codex-advisor\/cancel/);
  assert.match(source, /plugins\/dsh-codex-advisor\/prefs/);
  // The selectors are a compact chip + inline menu, not native selects.
  assert.match(source, /renderPrefsControls/);
  assert.match(source, /data-codex-advisor-prefs-menu/);
  assert.doesNotMatch(source, /prefsSelectStyle/);
  assert.match(source, /data-codex-advisor-position-toggle/);
  // The brand mark itself is the switch: no extra header control, and the
  // trailing status/model cluster keeps its space.
  assert.match(source, /const showSwitch = cardHovered \|\| markHovered/);
  assert.match(source, /showSwitch \? h\(DockMark/);
  assert.doesNotMatch(source, /dockButton/);
  assert.doesNotMatch(source, /flex: '0 0 18px'/);
  assert.doesNotMatch(source, /wideLayout/);
  // The renderer knows its own build version and compares it with the running
  // Host version; a mismatch is a visible pill with a controlled reload.
  assert.match(source, /const CLIENT_VERSION = '([^']+)';/);
  assert.match(source, /function compareVersion/);
  assert.match(source, /function VersionMismatch/);
  assert.match(source, /data-codex-advisor-version-mismatch/);
  assert.match(source, /data-codex-advisor-client-version/);
  assert.match(source, /window\.location\.reload\(\)/);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const clientVersion = source.match(/const CLIENT_VERSION = '([^']+)';/)[1];
  assert.equal(clientVersion, pkg.version, 'CLIENT_VERSION must match package.json');
});

test('the screenshot harness keeps SVG camelCase attributes intact', () => {
  const harness = readFileSync(new URL('../scripts/shot-card.mjs', import.meta.url), 'utf8');
  // Kebab-casing viewBox renders as view-box, which silently drops the
  // viewport and clips the mark: the images then lie about the real card.
  assert.match(harness, /SVG_CAMEL/);
  assert.match(harness, /'viewBox'/);
  assert.match(harness, /SVG_CAMEL\.has\(key\)/);
});

test('client registers, renders, and resolves split-pane session focus', () => {
  const components = new Map();
  const elements = [];
  const React = {
    createElement(type, props, ...children) {
      const element = { type, props: props ?? {}, children };
      elements.push(element);
      return element;
    },
    useState(initial) { return [initial, () => {}]; },
    useEffect() {},
    useLayoutEffect() {},
    useCallback(fn) { return fn; },
    useMemo(fn) { return fn(); },
    useRef(initial) { return { current: initial }; },
  };
  const t = (key) => key;
  const ctx = {
    effect(fn) { fn(); },
    get() { return undefined; },
    locale: { register() {}, bind() { return t; } },
    slots: {
      inject(name, fn) { fn(); },
      register(options, component) {
        components.set(options.id, component);
        return () => {};
      },
    },
  };
  global.window = {
    __CODEX_ADVISOR_TEST__: true,
    __ModuleLoader__: {
      load({ factory }) {
        factory(() => React).apply(ctx);
      },
    },
  };

  require('../client.js');

  const card = components.get('codex-advisor-card');
  assert.equal(typeof card, 'function');
  assert.ok(card({ t }));

  const panel = components.get('codex-advisor');
  assert.equal(typeof panel, 'function');
  assert.ok(panel({ t }));

  const hooks = global.window.__codexAdvisorTest;
  assert.ok(hooks);
  const arcs = hooks.quotaArcPaths(240, 64, 7, 1.5);
  // Both arcs start at the top-edge centre and finish at the 45-degree midpoint
  // of the bottom-right rounded corner (the five-hour arc wraps that corner on
  // its way there).
  assert.ok(arcs.fiveHour.startsWith('M120 0.75'));
  assert.ok(arcs.weekly.startsWith('M120 0.75'));
  assert.equal((arcs.fiveHour.match(/A/g) || []).length, 2);
  assert.equal((arcs.weekly.match(/A/g) || []).length, 3);
  const endOf = (d) => d.trim().split(/\s+/).slice(-2).join(' ');
  assert.equal(endOf(arcs.fiveHour), endOf(arcs.weekly), 'both arcs must end at the same corner midpoint');
  assert.equal(hooks.quotaFill({ known: true, remainingPercent: 62 }), 0.62);
  assert.equal(hooks.quotaFill({ known: false, remainingPercent: 62 }), null);
  assert.equal(hooks.quotaFill({ known: true, remainingPercent: 140 }), 1);
  assert.equal(hooks.compareVersion('0.11.9', '0.11.10'), -1);
  assert.equal(hooks.compareVersion('0.11.11', '0.11.10'), 1);
  assert.equal(hooks.compareVersion('0.11.11', '0.11.11'), 0);
  assert.equal(hooks.VersionMismatch({ t, hostVersion: hooks.CLIENT_VERSION }), null);
  const older = hooks.VersionMismatch({ t, hostVersion: '0.11.99' });
  assert.equal(older.type, 'button');
  assert.equal(older.props['data-codex-advisor-version-mismatch'], 'client-older');
  assert.match(older.children[0], /reloadUiShort/);
  const newer = hooks.VersionMismatch({ t, hostVersion: '0.11.1' });
  assert.equal(newer.props['data-codex-advisor-version-mismatch'], 'client-newer');
  let reloads = 0;
  global.window.location = { reload: () => { reloads += 1; } };
  older.props.onClick();
  newer.props.onClick();
  assert.equal(reloads, 1, 'only a client-older mismatch may reload the page');
  delete global.window.location;

  const fakeElement = (name, parent, attrs = {}) => {
    const node = {
      nodeType: 1,
      name,
      parentElement: parent,
      attrs,
      contains(candidate) {
        for (let current = candidate; current; current = current.parentElement) {
          if (current === node) return true;
        }
        return false;
      },
      getAttribute(key) {
        return Object.prototype.hasOwnProperty.call(attrs, key) ? attrs[key] : null;
      },
    };
    return node;
  };
  const documentElement = fakeElement('documentElement', null);
  const body = fakeElement('body', documentElement);
  const shell = fakeElement('split-shell', body);
  const paneA = fakeElement('pane-a', shell, { 'aria-selected': 'true' });
  const composerA = fakeElement('composer-a', paneA);
  const markerA = fakeElement('marker-a', composerA);
  const targetA = fakeElement('target-a', paneA);
  const paneB = fakeElement('pane-b', shell);
  const composerB = fakeElement('composer-b', paneB);
  const markerB = fakeElement('marker-b', composerB);
  const targetB = fakeElement('target-b', paneB);
  const targetShared = fakeElement('shared-toolbar', shell);
  const probes = new Map([
    ['session-a', new Set([markerA])],
    ['session-b', new Set([markerB])],
  ]);
  assert.equal(hooks.resolveSessionForTarget(targetA, probes, { body, documentElement }), 'session-a');
  assert.equal(hooks.resolveSessionForTarget(targetShared, probes, { body, documentElement }), null);
  assert.equal(hooks.findExplicitFocusedSession(probes, { body, documentElement }), 'session-a');
  paneB.attrs['aria-selected'] = 'true';
  paneA.attrs['aria-selected'] = 'false';
  paneB.attrs['data-focused'] = 'true';
  assert.equal(hooks.findExplicitFocusedSession(probes, { body, documentElement }), 'session-b');
  paneA.attrs['data-focused'] = 'true';
  assert.equal(hooks.findExplicitFocusedSession(probes, { body, documentElement }), 'session-a');
  delete paneA.attrs['data-focused'];
  paneA.attrs['aria-selected'] = 'true';
  paneB.attrs['aria-selected'] = 'false';
  delete paneB.attrs['data-focused'];
  const probe = hooks.SessionProbe({ sessionId: 'session-a' });
  assert.equal(probe.type, 'span');
  assert.equal(probe.props['data-codex-advisor-session-probe'], 'session-a');
  assert.equal(probe.props.style.display, 'none');
  const listeners = new Map();
  const fakeDocument = {
    body,
    documentElement,
    activeElement: null,
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type, target) {
      for (const listener of listeners.get(type) ?? []) listener({ target });
    },
  };
  global.document = fakeDocument;
  hooks.setActiveSession(null);
  const offA = hooks.registerSessionProbe('session-a', markerA);
  const offB = hooks.registerSessionProbe('session-b', markerB);
  assert.equal(hooks.getActiveSession(), 'session-a');
  fakeDocument.dispatch('pointerdown', targetA);
  assert.equal(hooks.getActiveSession(), 'session-a');
  fakeDocument.dispatch('pointerdown', targetB);
  assert.equal(hooks.getActiveSession(), 'session-b');
  fakeDocument.dispatch('pointerdown', targetShared);
  assert.equal(hooks.getActiveSession(), 'session-b');
  fakeDocument.dispatch('pointerdown', targetA);
  assert.equal(hooks.getActiveSession(), 'session-a');
  offA();
  assert.equal(hooks.getActiveSession(), 'session-b');
  offB();
  assert.equal(hooks.getActiveSession(), null);
  delete global.document;

  const flattenTypes = (node, out = []) => {
    if (node === null || node === undefined || typeof node === 'string') return out;
    if (Array.isArray(node)) {
      for (const child of node) flattenTypes(child, out);
      return out;
    }
    if (node.type) out.push(node.type);
    for (const child of node.children ?? []) flattenTypes(child, out);
    return out;
  };

  const markdown = hooks.renderMarkdown([
    '## Heading',
    '',
    '- **bold** and `code`',
    '',
    '> quoted',
    '',
    '```js',
    'const x = 1;',
    '```',
    '',
    '[link](https://example.com)',
  ].join('\n'));
  const markdownTypes = flattenTypes(markdown);
  for (const type of ['h2', 'ul', 'strong', 'code', 'blockquote', 'pre', 'a']) {
    assert.ok(markdownTypes.includes(type), `expected markdown element ${type}`);
  }

  const rawHtml = flattenTypes(hooks.renderInlineMarkdown('<script>alert(1)</script>'));
  assert.ok(!rawHtml.includes('script'));

  const unsafeLink = flattenTypes(hooks.renderInlineMarkdown('[x](javascript:alert(1))'));
  assert.ok(!unsafeLink.includes('a'));

  const rail = hooks.ThreadRail({
    threads: [
      { threadId: 'a', label: 'Alpha', model: 'gpt-6.1-sol', turnCount: 2, active: true },
      { threadId: 'b', label: 'Beta', model: 'gpt-6-luna', turnCount: 1, active: false },
    ],
    selectedId: 'b',
    onSelect() {},
  });
  assert.equal(rail.type, 'div');
  assert.equal(rail.children[1].props.role, 'tablist');
  assert.equal(flattenTypes(rail.children[1]).filter((type) => type === 'button').length, 2);

  const turn = {
    turn_id: 't1',
    status: 'completed',
    created_at: Date.now(),
    ask: '## Ask',
    answer: '```js\nconst x = 1;\n```',
    model: 'gpt-6-luna',
    effort: 'low',
  };
  assert.ok(hooks.TurnCard({ turn, t }));

  assert.ok(elements.length > 0);
  delete global.window;
});
