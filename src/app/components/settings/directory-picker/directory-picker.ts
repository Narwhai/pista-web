import { Component, inject, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { LucideDynamicIcon } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';

interface DirectoryEntry {
  name: string;
  path: string;
}

interface BrowseResponse {
  current: string;
  parent: string;
  directories: DirectoryEntry[];
}

@Component({
  selector: 'app-directory-picker',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './directory-picker.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './directory-picker.css',
})
export class DirectoryPickerComponent {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8080/api';

  /** Emits the selected directory path when the user confirms. */
  readonly selected = output<string>();

  /** Emits when the modal is cancelled / closed. */
  readonly cancelled = output<void>();

  readonly loading = signal(false);
  readonly error = signal('');
  readonly currentPath = signal('');
  readonly parentPath = signal('');
  readonly directories = signal<DirectoryEntry[]>([]);

  /** Track which entry is highlighted (clicked once). */
  readonly highlightedPath = signal('');

  constructor() {
    this.browse('');
  }

  async browse(path: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.highlightedPath.set('');

    try {
      const params = path ? `?path=${encodeURIComponent(path)}` : '';
      const res = await firstValueFrom(
        this.http.get<BrowseResponse>(`${this.apiUrl}/browse${params}`),
      );
      this.currentPath.set(res.current);
      this.parentPath.set(res.parent);
      this.directories.set(res.directories);
    } catch {
      this.error.set('Could not read this directory.');
    } finally {
      this.loading.set(false);
    }
  }

  onEntryClick(entry: DirectoryEntry): void {
    // Single click → highlight
    this.highlightedPath.set(entry.path);
  }

  onEntryDblClick(entry: DirectoryEntry): void {
    // Double-click → navigate into
    void this.browse(entry.path);
  }

  goUp(): void {
    const parent = this.parentPath();
    if (parent) {
      void this.browse(parent);
    }
  }

  /** Select the currently highlighted directory, or the current directory if nothing is highlighted. */
  confirm(): void {
    const path = this.highlightedPath() || this.currentPath();
    if (path) {
      this.selected.emit(path);
    }
  }

  cancel(): void {
    this.cancelled.emit();
  }

  /** Helper: extract the last segment of a path for display. */
  dirNameOf(path: string): string {
    if (!path) return '';
    const parts = path.replace(/[/\\]+$/, '').split(/[/\\]/);
    return parts[parts.length - 1] || path;
  }

  /** Label for the selected item — highlighted entry name, or current directory name. */
  selectionLabel(): string {
    const hl = this.highlightedPath();
    if (hl) return this.dirNameOf(hl);
    return this.dirNameOf(this.currentPath());
  }
}
