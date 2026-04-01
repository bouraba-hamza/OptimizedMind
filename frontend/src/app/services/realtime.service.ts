import { Injectable } from "@angular/core";
import { Observable, Subject } from "rxjs";
import { RealtimePacket } from "./models";

@Injectable({ providedIn: "root" })
export class RealtimeService {
  private socket?: WebSocket;
  private readonly packetsSubject = new Subject<RealtimePacket>();

  packets$(): Observable<RealtimePacket> {
    return this.packetsSubject.asObservable();
  }

  connect(): void {
    if (this.socket && this.socket.readyState <= 1) {
      return;
    }

    this.socket = new WebSocket("ws://localhost:4000/ws");

    this.socket.onmessage = (event) => {
      try {
        const packet = JSON.parse(event.data) as RealtimePacket;
        this.packetsSubject.next(packet);
      } catch {
        // Ignore malformed packets in demo mode.
      }
    };
  }
}
