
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
  color?: string;
}

export interface ProcessEdge {
  id: string;
  source: string;
  target: string;
  count: number;
  label?: string;
  color?: string;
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
  reworkActivities: Record<string, number>;
  reworkPercentage: number;
}

export interface Variant {
  id: number;
  path: string[];
  count: number;
  percentage: number;
  color?: string;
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

export interface ColumnMapping {
  source: string;
  target: 'case_id' | 'activity' | 'timestamp' | 'resource' | 'cost' | 'other';
  label?: string; // Custom label for other columns
}

export type ViewMode = 'process-map' | 'metrics' | 'event-log' | 'variants';
