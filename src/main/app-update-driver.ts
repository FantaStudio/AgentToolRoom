import type { AppUpdateSnapshot } from '../contracts/app-update';

export interface AppUpdateDriver {
  read(): AppUpdateSnapshot;
  setAutomatic(value: boolean): Promise<void>;
  check(): Promise<void>;
  download(): Promise<void>;
  install(): Promise<void>;
  start(): void;
  stop(): void;
}

export type AppUpdateListener = (snapshot: AppUpdateSnapshot) => void;
