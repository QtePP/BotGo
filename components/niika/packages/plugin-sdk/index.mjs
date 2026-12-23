/** Version for the minimal, in-process, trusted read-only provider interface. */
export const SDK_VERSION = '1.0.0';

export function isProviderId(id) {
  return typeof id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(id) &&
    !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(id);
}

export function isComponentVersion(version) {
  return typeof version === 'string' && /^(0|[1-9]\d{0,8})(\.(0|[1-9]\d{0,8})){2}$/.test(version);
}

/**
 * Choose one explicit provider. An invalid, missing or ambiguous choice never falls back.
 * @param {Array<object>} providers Reviewed implementations imported by the host.
 * @param {string} id Provider ID from the local profile.
 * @returns {{current: Function, dispose: Function, metadata: object}} One isolated handle.
 */
export function openReader(providers, id) {
  if (!Array.isArray(providers) || !isProviderId(id)) {
    throw new TypeError('日志提供方标识无效');
  }
  const selected = providers.filter(p => p?.id === id);
  if (selected.length !== 1) throw new Error('日志提供方未注册或重复注册');
  const p = selected[0];
  if (p.service !== 'logs.read' || p.sdk !== SDK_VERSION || typeof p.open !== 'function' ||
      !isComponentVersion(p.version)) {
    throw new Error('日志提供方版本或接口不兼容');
  }
  let handle = p.open();
  if (typeof handle?.parse !== 'function' || typeof handle?.select !== 'function' ||
      (handle.dispose !== undefined && typeof handle.dispose !== 'function')) {
    if (typeof handle?.dispose === 'function') handle.dispose();
    throw new Error('日志提供方缺少有效的读取接口');
  }
  return Object.freeze({
    metadata: Object.freeze({ id, version: p.version, sdk: SDK_VERSION, service: p.service }),
    current() {
      if (!handle) throw new Error('日志工作台已关闭');
      return handle;
    },
    dispose() {
      const active = handle;
      handle = null;
      active?.dispose?.();
    }
  });
}
