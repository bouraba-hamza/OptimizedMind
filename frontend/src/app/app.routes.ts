import { Routes } from "@angular/router";
import { UploadPageComponent } from "./pages/upload/upload-page.component";
import { DashboardPageComponent } from "./pages/dashboard/dashboard-page.component";
import { ImmersivePageComponent } from "./pages/immersive/immersive-page.component";
import { InsightsPageComponent } from "./pages/insights/insights-page.component";

export const appRoutes: Routes = [
  { path: "", redirectTo: "upload", pathMatch: "full" },
  { path: "upload", component: UploadPageComponent },
  { path: "dashboard", component: DashboardPageComponent },
  { path: "immersive", component: ImmersivePageComponent },
  { path: "insights", component: InsightsPageComponent }
];
