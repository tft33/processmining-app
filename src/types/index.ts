
export interface EventLogEntry {
  caseId: string;
  activity: string;
  timestamp: string;
  resource?: string;
  cost?: number;
  [key: string]: any; // For any additional columns
}

export interface ProcessNode {
  id: string;
  label: string;
  type: 'start' | 'activity' | 'end';
  count: number;
  x?: number;
  y?: number;
}

export interface ProcessEdge {
  id: string;
  source: string;
  target: string;
  count: number;
  label?: string;
}

export interface ProcessMap {
  nodes: ProcessNode[];
  edges: ProcessEdge[];
}

export interface Metrics {
  totalCases: number;
  totalEvents: number;
  avgCaseDuration: number;
  medianCaseDuration: number;
  activitiesCount: Record<string, number>;
  variantsCount: number;
  resourcesUtilization: Record<string, number>;
  startActivities: Record<string, number>;
  endActivities: Record<string, number>;
}

export interface Variant {
  id: number;
  path: string[];
  count: number;
  percentage: number;
}

export interface CaseDetails {
  caseId: string;
  startTime: string;
  endTime: string;
  duration: number;
  activities: number;
  variant: number;
  events: EventLogEntry[];
}

export type ViewMode = 'process-map' | 'metrics' | 'event-log' | 'variants';
