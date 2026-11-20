import { app } from 'electron';
import type { LaunchAtLogin } from '../contracts/launch-at-login';

export function readLaunchAtLogin(): LaunchAtLogin {
  const platform = process.platform;
  if (platform !== 'darwin' && platform !== 'win32') return 'unsupported';
  if (!app.isPackaged) return 'development';
  try {
    const settings = app.getLoginItemSettings();
    if (platform === 'darwin') {
      if (settings.status === 'requires-approval') return 'requires-approval';
      if (settings.status === 'not-found') return 'unavailable';
      return settings.status === 'enabled' ? 'enabled' : 'disabled';
    }
    return settings.openAtLogin && settings.executableWillLaunchAtLogin
      ? 'enabled'
      : 'disabled';
  } catch {
    return 'unavailable';
  }
}

export function setLaunchAtLogin(enabled: boolean): LaunchAtLogin {
  const current = readLaunchAtLogin();
  if (
    current !== 'enabled' &&
    current !== 'disabled' &&
    current !== 'requires-approval'
  )
    return current;
  try {
    app.setLoginItemSettings({ openAtLogin: enabled });
  } catch {
    throw new Error('LAUNCH_AT_LOGIN_WRITE_FAILED');
  }
  return readLaunchAtLogin();
}
