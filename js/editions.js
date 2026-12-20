// Build-target edition flag. Chrome builds keep 'chrome'; scripts/package.mjs patches Edge builds to 'edge'.
export const BUILD_EDITION = 'chrome';

export function resolveEdition() {
  return BUILD_EDITION === 'edge' ? 'edge' : 'chrome';
}

export const EDITION_META = {
  chrome: {
    id: 'chrome',
    label: 'Chrome Edition',
    short: 'Chrome',
    defaultEngine: 'google',
    accountLabel: 'Google Account Switcher',
  },
  edge: {
    id: 'edge',
    label: 'Edge Edition',
    short: 'Edge',
    defaultEngine: 'bing',
    accountLabel: 'Browser & Microsoft Account Switcher',
  },
};
