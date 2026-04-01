import { Component } from "@angular/core";
import { AsyncPipe, CommonModule, JsonPipe } from "@angular/common";
import { IonButton, IonCard, IonCardContent, IonCardHeader, IonCardTitle } from "@ionic/angular/standalone";
import { StateService } from "../../services/state.service";
import { ApiService } from "../../services/api.service";

@Component({
  selector: "app-dashboard-page",
  standalone: true,
  imports: [CommonModule, AsyncPipe, JsonPipe, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonButton],
  templateUrl: "./dashboard-page.component.html",
  styleUrl: "./dashboard-page.component.scss"
})
export class DashboardPageComponent {
  readonly twins$ = this.state.twins$;

  constructor(private readonly state: StateService, private readonly api: ApiService) {}

  async refresh(): Promise<void> {
    const twins = await this.api.getTwins();
    const insights = await this.api.getInsights();
    this.state.setData(twins, insights);
  }

  avgTemperature(twins: { temperature: number }[] | null): number {
    if (!twins || twins.length === 0) return 0;
    return twins.reduce((acc, twin) => acc + twin.temperature, 0) / twins.length;
  }
}
