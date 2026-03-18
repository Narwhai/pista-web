import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface SettingsMap {
  [key: string]: string;
}

@Injectable({
  providedIn: 'root',
})
export class SettingsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8080/api';

  /** All settings loaded from the backend, keyed by setting name. */
  readonly settings = signal<SettingsMap>({});

  /** Whether settings have been fetched at least once. */
  readonly loaded = signal(false);

  /** Fetch all settings from the backend. */
  async loadSettings(): Promise<SettingsMap> {
    try {
      const data = await firstValueFrom(this.http.get<SettingsMap>(`${this.apiUrl}/settings`));
      const map = data ?? {};
      this.settings.set(map);
      this.loaded.set(true);
      return map;
    } catch (error) {
      console.error('Failed to load settings', error);
      this.loaded.set(true);
      return {};
    }
  }

  /** Get a single setting value (from the local cache). */
  get(key: string): string | undefined {
    return this.settings()[key];
  }

  /** Save a single setting. Updates the backend and local cache. */
  async set(key: string, value: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.put(`${this.apiUrl}/settings/${encodeURIComponent(key)}`, { value }),
      );
      this.settings.update((prev) => ({ ...prev, [key]: value }));
    } catch (error) {
      console.error(`Failed to save setting "${key}"`, error);
      throw error;
    }
  }

  /** Save multiple settings at once. */
  async setMany(settings: SettingsMap): Promise<void> {
    try {
      await firstValueFrom(this.http.put(`${this.apiUrl}/settings`, { settings }));
      this.settings.update((prev) => ({ ...prev, ...settings }));
    } catch (error) {
      console.error('Failed to save settings', error);
      throw error;
    }
  }

  /** Delete a setting by key. */
  async delete(key: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.delete(`${this.apiUrl}/settings/${encodeURIComponent(key)}`),
      );
      this.settings.update((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } catch (error) {
      console.error(`Failed to delete setting "${key}"`, error);
      throw error;
    }
  }
}
