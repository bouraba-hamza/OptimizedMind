import { Injectable } from "@angular/core";
import { BehaviorSubject } from "rxjs";
import { Insight, MachineTwin } from "./models";
import { RealtimeService } from "./realtime.service";

@Injectable({ providedIn: "root" })
export class StateService {
  readonly twins$ = new BehaviorSubject<MachineTwin[]>([]);
  readonly insights$ = new BehaviorSubject<Insight[]>([]);

  constructor(realtime: RealtimeService) {
    realtime.connect();
    realtime.packets$().subscribe((packet) => {
      if (packet.twins) this.twins$.next(packet.twins);
      if (packet.insights) this.insights$.next(packet.insights);
    });
  }

  setData(twins: MachineTwin[], insights: Insight[]): void {
    this.twins$.next(twins);
    this.insights$.next(insights);
  }
}
