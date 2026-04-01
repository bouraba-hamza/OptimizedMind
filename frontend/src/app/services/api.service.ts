import { Injectable } from "@angular/core";
import { Insight, MachineTwin } from "./models";

@Injectable({ providedIn: "root" })
export class ApiService {
  private readonly baseUrl = "http://localhost:4000/api";

  async uploadGLP(file: File): Promise<{
    twins: MachineTwin[];
    insights: Insight[];
  }> {
    const body = new FormData();
    body.append("file", file);

    const res = await fetch(`${this.baseUrl}/glp/upload`, {
      method: "POST",
      body
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Upload failed" }));
      throw new Error(err.error || "Upload failed");
    }

    return res.json();
  }

  async getTwins(): Promise<MachineTwin[]> {
    const res = await fetch(`${this.baseUrl}/twins`);
    const data = await res.json();
    return data.twins || [];
  }

  async getInsights(): Promise<Insight[]> {
    const res = await fetch(`${this.baseUrl}/insights`);
    const data = await res.json();
    return data.insights || [];
  }

  async startSimulation(): Promise<void> {
    await fetch(`${this.baseUrl}/simulation/start`, { method: "POST" });
  }

  async stopSimulation(): Promise<void> {
    await fetch(`${this.baseUrl}/simulation/stop`, { method: "POST" });
  }
}
