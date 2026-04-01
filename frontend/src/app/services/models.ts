export interface MachineTwin {
  $dtId: string;
  factory: string;
  type: string;
  position: { x: number; y: number; z: number };
  temperature: number;
  status: string;
  updatedAt: string;
}

export interface Insight {
  severity: "critical" | "warning" | "info" | "ok";
  twinId: string;
  message: string;
}

export interface RealtimePacket {
  type: string;
  timestamp?: string;
  twins?: MachineTwin[];
  insights?: Insight[];
}
