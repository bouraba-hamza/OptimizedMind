import { Component } from "@angular/core";
import { CommonModule } from "@angular/common";
import { Router } from "@angular/router";
import { IonButton, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonText } from "@ionic/angular/standalone";
import { ApiService } from "../../services/api.service";
import { StateService } from "../../services/state.service";

@Component({
  selector: "app-upload-page",
  standalone: true,
  imports: [CommonModule, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonButton, IonText],
  templateUrl: "./upload-page.component.html",
  styleUrl: "./upload-page.component.scss"
})
export class UploadPageComponent {
  file?: File;
  status = "Select a GLP file to start simulation.";
  busy = false;

  constructor(
    private readonly api: ApiService,
    private readonly state: StateService,
    private readonly router: Router
  ) {}

  onFileSelected(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.file = target.files?.[0];
    if (this.file) {
      this.status = `Ready: ${this.file.name}`;
    }
  }

  async upload(): Promise<void> {
    if (!this.file) {
      this.status = "Please choose a .glp file first.";
      return;
    }

    this.busy = true;
    this.status = "Uploading, parsing GLP, and starting simulation...";

    try {
      const result = await this.api.uploadGLP(this.file);
      this.state.setData(result.twins, result.insights);
      this.status = "Simulation started. Redirecting to dashboard...";
      setTimeout(() => this.router.navigateByUrl("/dashboard"), 500);
    } catch (error) {
      this.status = error instanceof Error ? error.message : "Upload failed";
    } finally {
      this.busy = false;
    }
  }
}
