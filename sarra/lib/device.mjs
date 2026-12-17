/*
 * Device resolution for the visit tracker.
 *
 * WHAT IS ACTUALLY AVAILABLE, per platform:
 *   Android (Chrome/Edge/Samsung)  exact model, e.g. "Pixel 8 Pro" or
 *                                  "SM-S918B" - via Sec-CH-UA-Model or
 *                                  navigator.userAgentData.model.
 *   iPhone / iPad (Safari, any)     NEVER the exact model. WebKit's UA is
 *                                  frozen to "iPhone" / "iPad"; Client Hints
 *                                  do not exist there. The best possible is
 *                                  a screen-size + DPR family guess, and
 *                                  several models share one screen.
 *   Desktop                        no model exists; the OS is the answer.
 *
 * So `modelSource` is part of every record: 'client-hint' is exact,
 * 'resolution-guess' is a family, 'user-agent' is whatever the UA admits.
 * The dashboard shows it next to the model instead of pretending all three
 * are the same quality of fact.
 */

/* CSS viewport (points) x devicePixelRatio -> iPhone family. Several
 * models share a viewport, so the label lists the family, latest first. */
const IPHONE_SCREENS = [
  [320, 568, 2, 'iPhone 5 / SE (1st gen)'],
  [375, 667, 2, 'iPhone 6 / 7 / 8 / SE (2nd-3rd gen)'],
  [414, 736, 3, 'iPhone 6 Plus / 7 Plus / 8 Plus'],
  [375, 812, 3, 'iPhone X / XS / 11 Pro / 12-13 mini'],
  [390, 844, 3, 'iPhone 12 / 13 / 14'],
  [393, 852, 3, 'iPhone 14 Pro / 15 / 15 Pro / 16'],
  [402, 874, 3, 'iPhone 16 Pro'],
  [414, 896, 2, 'iPhone XR / 11'],
  [414, 896, 3, 'iPhone XS Max / 11 Pro Max'],
  [428, 926, 3, 'iPhone 12-13 Pro Max / 14 Plus'],
  [430, 932, 3, 'iPhone 14 Pro Max / 15 Plus / 15-16 Pro Max'],
  [440, 956, 3, 'iPhone 16 Pro Max'],
];

const IPAD_SCREENS = [
  [744, 1133, 2, 'iPad mini (6th gen)'],
  [768, 1024, 2, 'iPad (older) / mini (5th) / Air (3rd)'],
  [810, 1080, 2, 'iPad (7th-9th gen)'],
  [820, 1180, 2, 'iPad Air (4th-5th) / iPad (10th)'],
  [834, 1194, 2, 'iPad Air 11" / iPad Pro 11"'],
  [1024, 1366, 2, 'iPad Pro 12.9"'],
];

/** Normalised lookup: orientation-independent, 2px tolerance. */
function matchScreen(table, w, h, dpr) {
  const sw = Math.min(w, h);
  const sh = Math.max(w, h);
  for (const [tw, th, tdpr, label] of table) {
    if (Math.abs(tdpr - dpr) > 0.01) continue;
    if (Math.abs(tw - sw) <= 2 && Math.abs(th - sh) <= 2) return label;
  }
  return '';
}

export function appleModelGuess(screenW, screenH, dpr, deviceType) {
  if (!screenW || !screenH) return '';
  const table = deviceType === 'tablet' ? IPAD_SCREENS : IPHONE_SCREENS;
  return matchScreen(table, screenW, screenH, dpr);
}

const WINDOWS_VERSIONS = {
  '10.0': 'Windows 10 / 11', // indistinguishable in the UA; hints say 13+ for 11
  '6.3': 'Windows 8.1',
  '6.2': 'Windows 8',
  '6.1': 'Windows 7',
};

const MACOS_VERSIONS = {
  '10_15': 'macOS Catalina or newer (UA frozen)',
  '10_14': 'macOS Mojave',
  '10_13': 'macOS High Sierra',
};

/** UA -> { deviceType, vendor, model, os, osVersion, browser, browserVersion }. */
export function parseUA(ua = '') {
  const out = {
    deviceType: 'desktop',
    vendor: '',
    model: '',
    os: '',
    osVersion: '',
    browser: '',
    browserVersion: '',
  };
  if (!ua) return out;

  let m;
  if ((m = /iPhone OS (\d+)[_.](\d+)/.exec(ua))) {
    out.deviceType = 'phone';
    out.vendor = 'Apple';
    out.model = 'iPhone';
    out.os = 'iOS';
    out.osVersion = `${m[1]}.${m[2]}`;
  } else if ((m = /iPad; CPU OS (\d+)[_.](\d+)/.exec(ua))) {
    out.deviceType = 'tablet';
    out.vendor = 'Apple';
    out.model = 'iPad';
    out.os = 'iPadOS';
    out.osVersion = `${m[1]}.${m[2]}`;
  } else if ((m = /iPod touch; CPU iPhone OS (\d+)[_.](\d+)/.exec(ua))) {
    out.deviceType = 'phone';
    out.vendor = 'Apple';
    out.model = 'iPod touch';
    out.os = 'iOS';
    out.osVersion = `${m[1]}.${m[2]}`;
  } else if (ua.includes('Android')) {
    out.deviceType = /Mobile/.test(ua) ? 'phone' : 'tablet';
    out.vendor = 'Android';
    out.os = 'Android';
    const av = /Android ([\d.]+)/.exec(ua);
    out.osVersion = av ? av[1] : '';
    const mm = /Android [\d.]+; ?([^;)]+?)(?:\s+Build[/:][^;)]*)?(?:;|\))/.exec(ua);
    let model = mm ? mm[1].trim() : '';
    model = model.replace(/\s+wv$/, '').trim();
    if (model && model !== 'K' && !/^[\d.]+$/.test(model)) out.model = model;
    else out.model = 'Android device';
  } else if ((m = /Windows NT ([\d.]+)/.exec(ua))) {
    out.os = 'Windows';
    out.osVersion = WINDOWS_VERSIONS[m[1]] || `Windows NT ${m[1]}`;
  } else if ((m = /Mac OS X (\d+)[_.](\d+)/.exec(ua))) {
    out.os = 'macOS';
    out.osVersion = MACOS_VERSIONS[`${m[1]}_${m[2]}`] || `macOS ${m[1]}.${m[2]}+`;
  } else if (ua.includes('CrOS')) {
    out.os = 'ChromeOS';
  } else if (ua.includes('Linux')) {
    out.os = 'Linux';
  }

  const browsers = [
    [/Edg(?:A|iOS)?\/([\d.]+)/, 'Edge'],
    [/OPR\/([\d.]+)/, 'Opera'],
    [/SamsungBrowser\/([\d.]+)/, 'Samsung Internet'],
    [/CriOS\/([\d.]+)/, 'Chrome (iOS)'],
    [/FxiOS\/([\d.]+)/, 'Firefox (iOS)'],
    [/Firefox\/([\d.]+)/, 'Firefox'],
    [/Chrome\/([\d.]+)/, 'Chrome'],
    [/Version\/([\d.]+).*Safari/, 'Safari'],
  ];
  for (const [re, name] of browsers) {
    const bm = re.exec(ua);
    if (bm) {
      out.browser = name;
      out.browserVersion = bm[1];
      break;
    }
  }
  return out;
}

/**
 * Final model for one visit. Precedence:
 *   exact client hint > Android UA model > Apple screen family > UA label.
 */
export function resolveModel({ userAgent = '', uaModel = '', client = {} }) {
  const hints = client.uaData || {};
  const hintModel = typeof hints.model === 'string' ? hints.model.trim() : '';
  if (hintModel) return { model: hintModel, modelSource: 'client-hint' };
  if (uaModel) return { model: uaModel, modelSource: 'client-hint' };

  const parsed = parseUA(userAgent);
  if (parsed.vendor === 'Apple' && client.screenW && client.screenH) {
    const guess = appleModelGuess(
      Number(client.screenW),
      Number(client.screenH),
      Number(client.dpr) || 1,
      parsed.deviceType,
    );
    if (guess) return { model: guess, modelSource: 'resolution-guess' };
  }

  if (parsed.model) return { model: parsed.model, modelSource: 'user-agent' };
  if (parsed.os) return { model: `${parsed.os} desktop`, modelSource: 'user-agent' };
  return { model: 'Unknown', modelSource: 'none' };
}
