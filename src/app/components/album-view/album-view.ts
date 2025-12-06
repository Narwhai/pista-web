import { CommonModule } from "@angular/common";
import { Component, computed, inject, input } from "@angular/core";
import { Album } from "../../_shared/models/album";
import { LibraryService } from "../../services/library";

@Component({
  selector: 'app-album-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './album-view.html',
  styleUrl: './album-view.css'
})
export class AlbumViewComponent {

  readonly #libraryService = inject(LibraryService);
  albumId = input.required<string>();
  album = computed(() => this.#libraryService.songs().filter(x => x.album === this.albumId()));

}
