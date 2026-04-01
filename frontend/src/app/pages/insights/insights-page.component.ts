import { Component } from "@angular/core";
import { AsyncPipe, CommonModule } from "@angular/common";
import { IonButton, IonCard, IonCardContent, IonCardHeader, IonCardTitle } from "@ionic/angular/standalone";
import { StateService } from "../../services/state.service";
import { ApiService } from "../../services/api.service";

@Component({
  selector: "app-insights-page",
  standalone: true,
  imports: [CommonModule, AsyncPipe, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonButton],
  templateUrl: "./insights-page.component.html",
  styleUrl: "./insights-page.component.scss"
})
export class InsightsPageComponent {
  readonly insights$ = this.state.insights$;

  constructor(private readonly state: StateService, private readonly api: ApiService) {}

  async start(): Promise<void> {
    await this.api.startSimulation();
  }

  async stop(): Promise<void> {
    await this.api.stopSimulation();
  }
}
