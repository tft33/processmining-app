
import { 
  EventLogEntry, 
  ProcessMap, 
  ProcessNode, 
  ProcessEdge,
  Metrics,
  Variant,
  CaseDetails,
  ColumnMapping
} from "@/types";

// Parse CSV file into event log entries with column mapping
export const parseCSV = (csvText: string, columnMappings?: ColumnMapping[]): EventLogEntry[] => {
  try {
    const lines = csvText.trim().split("\n");
    const headers = lines[0].split(",").map(h => h.trim());
    
    // If no column mappings are provided, use default name-based mapping
    if (!columnMappings) {
      // Map columns based on their names
      const headerMap: Record<string, number> = {};
      
      headers.forEach((header, index) => {
        const normalizedHeader = header.toLowerCase();
        headerMap[normalizedHeader] = index;
        
        // Handle common naming variations
        if (normalizedHeader === "case" || normalizedHeader === "caseid") {
          headerMap["case_id"] = index;
        } else if (normalizedHeader === "activity_name" || normalizedHeader === "event") {
          headerMap["activity"] = index;
        } else if (normalizedHeader === "time" || normalizedHeader === "time:timestamp") {
          headerMap["timestamp"] = index;
        }
      });
      
      // Validate required columns
      const requiredColumns = ["case_id", "activity", "timestamp"];
      const missingColumns = requiredColumns.filter(col => headerMap[col] === undefined);
      if (missingColumns.length > 0) {
        throw new Error(`Missing required columns: ${missingColumns.join(", ")}`);
      }
      
      // Parse data rows
      const result: EventLogEntry[] = [];
      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        
        const values = lines[i].split(",").map(v => v.trim());
        const entry: EventLogEntry = {
          caseId: values[headerMap["case_id"]],
          activity: values[headerMap["activity"]],
          timestamp: values[headerMap["timestamp"]],
        };
        
        // Add optional columns if present
        if (headerMap["resource"] !== undefined) {
          entry.resource = values[headerMap["resource"]];
        }
        
        if (headerMap["cost"] !== undefined) {
          entry.cost = parseFloat(values[headerMap["cost"]]);
        }
        
        // Add any other columns as custom attributes
        headers.forEach((header, index) => {
          const normalizedHeader = header.toLowerCase();
          if (!["case_id", "activity", "timestamp", "resource", "cost"].includes(normalizedHeader)) {
            entry[header] = values[index];
          }
        });
        
        result.push(entry);
      }
      
      // Sort by timestamp
      result.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      
      return result;
    } else {
      // Use provided column mappings
      const mappingsBySource: Record<string, ColumnMapping> = {};
      columnMappings.forEach(mapping => {
        mappingsBySource[mapping.source] = mapping;
      });
      
      // Find the indices of required columns
      const requiredMap: Record<string, number> = {};
      const targetToSource: Record<string, string> = {};
      
      headers.forEach((header, index) => {
        const mapping = mappingsBySource[header];
        if (mapping) {
          if (mapping.target === 'case_id' || mapping.target === 'activity' || mapping.target === 'timestamp') {
            requiredMap[mapping.target] = index;
          }
          targetToSource[mapping.target] = header;
        }
      });
      
      // Validate required mappings
      const requiredTargets = ['case_id', 'activity', 'timestamp'];
      const missingTargets = requiredTargets.filter(target => requiredMap[target] === undefined);
      if (missingTargets.length > 0) {
        throw new Error(`Missing required column mappings: ${missingTargets.join(", ")}`);
      }
      
      // Parse data rows
      const result: EventLogEntry[] = [];
      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        
        const values = lines[i].split(",").map(v => v.trim());
        const entry: EventLogEntry = {
          caseId: values[requiredMap['case_id']],
          activity: values[requiredMap['activity']],
          timestamp: values[requiredMap['timestamp']],
        };
        
        // Add optional mapped columns
        headers.forEach((header, index) => {
          const mapping = mappingsBySource[header];
          if (mapping) {
            if (mapping.target === 'resource') {
              entry.resource = values[index];
            } else if (mapping.target === 'cost') {
              entry.cost = parseFloat(values[index]);
            } else if (mapping.target === 'other') {
              // Use the custom label or source column name
              const key = mapping.label || mapping.source;
              entry[key] = values[index];
            }
          }
        });
        
        result.push(entry);
      }
      
      // Sort by timestamp
      result.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      
      return result;
    }
  } catch (error) {
    console.error("Error parsing CSV:", error);
    throw error;
  }
};

// Generate process map from event log
export const generateProcessMap = (eventLog: EventLogEntry[]): ProcessMap => {
  const nodes: Record<string, ProcessNode> = {};
  const edges: Record<string, ProcessEdge> = {};
  const caseActivities: Record<string, string[]> = {};
  
  // Group events by case and extract activity sequences
  eventLog.forEach(entry => {
    if (!caseActivities[entry.caseId]) {
      caseActivities[entry.caseId] = [];
    }
    caseActivities[entry.caseId].push(entry.activity);
    
    // Create or update node
    if (!nodes[entry.activity]) {
      nodes[entry.activity] = {
        id: entry.activity,
        label: entry.activity,
        type: 'activity',
        count: 0
      };
    }
    nodes[entry.activity].count++;
  });
  
  // Create start and end nodes
  const startNodeId = "start";
  const endNodeId = "end";
  
  nodes[startNodeId] = {
    id: startNodeId,
    label: "Start",
    type: 'start',
    count: Object.keys(caseActivities).length
  };
  
  nodes[endNodeId] = {
    id: endNodeId,
    label: "End",
    type: 'end',
    count: Object.keys(caseActivities).length
  };
  
  // Create edges from activity sequences
  Object.values(caseActivities).forEach(activities => {
    if (activities.length === 0) return;
    
    // Add edge from start to first activity
    const firstActivity = activities[0];
    const startEdgeId = `${startNodeId}-${firstActivity}`;
    
    if (!edges[startEdgeId]) {
      edges[startEdgeId] = {
        id: startEdgeId,
        source: startNodeId,
        target: firstActivity,
        count: 0
      };
    }
    edges[startEdgeId].count++;
    
    // Add edges between activities
    for (let i = 0; i < activities.length - 1; i++) {
      const source = activities[i];
      const target = activities[i + 1];
      const edgeId = `${source}-${target}`;
      
      if (!edges[edgeId]) {
        edges[edgeId] = {
          id: edgeId,
          source,
          target,
          count: 0
        };
      }
      edges[edgeId].count++;
    }
    
    // Add edge from last activity to end
    const lastActivity = activities[activities.length - 1];
    const endEdgeId = `${lastActivity}-${endNodeId}`;
    
    if (!edges[endEdgeId]) {
      edges[endEdgeId] = {
        id: endEdgeId,
        source: lastActivity,
        target: endNodeId,
        count: 0
      };
    }
    edges[endEdgeId].count++;
  });
  
  return {
    nodes: Object.values(nodes),
    edges: Object.values(edges)
  };
};

// Find rework activities (repeated activities within cases)
export const findReworkActivities = (eventLog: EventLogEntry[]): { 
  reworkActivities: Record<string, number>,
  reworkTotal: number,
  reworkPercentage: number
} => {
  const caseEvents: Record<string, EventLogEntry[]> = {};
  const reworkActivities: Record<string, number> = {};
  let reworkTotal = 0;
  
  // Group events by case
  eventLog.forEach(entry => {
    if (!caseEvents[entry.caseId]) {
      caseEvents[entry.caseId] = [];
    }
    caseEvents[entry.caseId].push(entry);
  });
  
  // Find repeated activities within each case
  Object.values(caseEvents).forEach(events => {
    events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    
    const seenActivities = new Set<string>();
    events.forEach(event => {
      if (seenActivities.has(event.activity)) {
        // This is a repeated activity
        reworkActivities[event.activity] = (reworkActivities[event.activity] || 0) + 1;
        reworkTotal++;
      } else {
        seenActivities.add(event.activity);
      }
    });
  });
  
  // Calculate overall rework percentage
  const totalActivities = eventLog.length;
  const reworkPercentage = (reworkTotal / totalActivities) * 100;
  
  return { reworkActivities, reworkTotal, reworkPercentage };
};

// Calculate metrics from event log
export const calculateMetrics = (eventLog: EventLogEntry[]): Metrics => {
  const caseEvents: Record<string, EventLogEntry[]> = {};
  const activitiesCount: Record<string, number> = {};
  const resourcesUtilization: Record<string, number> = {};
  const startActivities: Record<string, number> = {};
  const endActivities: Record<string, number> = {};
  
  // Group events by case
  eventLog.forEach(entry => {
    if (!caseEvents[entry.caseId]) {
      caseEvents[entry.caseId] = [];
    }
    caseEvents[entry.caseId].push(entry);
    
    // Count activities
    if (!activitiesCount[entry.activity]) {
      activitiesCount[entry.activity] = 0;
    }
    activitiesCount[entry.activity]++;
    
    // Count resources
    if (entry.resource && entry.resource.trim() !== "") {
      if (!resourcesUtilization[entry.resource]) {
        resourcesUtilization[entry.resource] = 0;
      }
      resourcesUtilization[entry.resource]++;
    }
  });
  
  // Calculate case durations
  const caseDurations: number[] = [];
  
  Object.values(caseEvents).forEach(events => {
    events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    
    if (events.length === 0) return;
    
    // Record start and end activities
    const firstActivity = events[0].activity;
    const lastActivity = events[events.length - 1].activity;
    
    if (!startActivities[firstActivity]) {
      startActivities[firstActivity] = 0;
    }
    startActivities[firstActivity]++;
    
    if (!endActivities[lastActivity]) {
      endActivities[lastActivity] = 0;
    }
    endActivities[lastActivity]++;
    
    // Calculate duration
    const startTime = new Date(events[0].timestamp).getTime();
    const endTime = new Date(events[events.length - 1].timestamp).getTime();
    const duration = (endTime - startTime) / (1000 * 60 * 60 * 24); // in days
    caseDurations.push(duration);
  });
  
  // Calculate avg and median durations
  const avgCaseDuration = caseDurations.length === 0 
    ? 0 
    : caseDurations.reduce((sum, duration) => sum + duration, 0) / caseDurations.length;
  
  const sortedDurations = [...caseDurations].sort((a, b) => a - b);
  const medianCaseDuration = sortedDurations.length === 0 
    ? 0 
    : sortedDurations[Math.floor(sortedDurations.length / 2)];
  
  // Calculate variants
  const caseVariants: Record<string, number> = {};
  
  Object.values(caseEvents).forEach(events => {
    const variantPath = events.map(e => e.activity).join(",");
    if (!caseVariants[variantPath]) {
      caseVariants[variantPath] = 0;
    }
    caseVariants[variantPath]++;
  });
  
  // Calculate rework metrics
  const { reworkActivities, reworkPercentage } = findReworkActivities(eventLog);
  
  return {
    totalCases: Object.keys(caseEvents).length,
    totalEvents: eventLog.length,
    avgCaseDuration,
    medianCaseDuration,
    activitiesCount,
    variantsCount: Object.keys(caseVariants).length,
    resourcesUtilization,
    startActivities,
    endActivities,
    reworkActivities,
    reworkPercentage
  };
};

// Extract variants from event log
export const extractVariants = (eventLog: EventLogEntry[]): Variant[] => {
  const caseEvents: Record<string, EventLogEntry[]> = {};
  
  // Group events by case
  eventLog.forEach(entry => {
    if (!caseEvents[entry.caseId]) {
      caseEvents[entry.caseId] = [];
    }
    caseEvents[entry.caseId].push(entry);
  });
  
  // Calculate variants
  const variantPaths: Record<string, number> = {};
  
  Object.values(caseEvents).forEach(events => {
    events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const variantPath = events.map(e => e.activity).join(",");
    if (!variantPaths[variantPath]) {
      variantPaths[variantPath] = 0;
    }
    variantPaths[variantPath]++;
  });
  
  const totalCases = Object.keys(caseEvents).length;
  
  // Convert to variant objects and sort by count
  const variants: Variant[] = Object.entries(variantPaths).map(([path, count], index) => ({
    id: index + 1,
    path: path.split(","),
    count,
    percentage: (count / totalCases) * 100
  }));
  
  return variants.sort((a, b) => b.count - a.count);
};

// Get case details
export const getCaseDetails = (eventLog: EventLogEntry[], caseId: string): CaseDetails | null => {
  const caseEvents = eventLog.filter(entry => entry.caseId === caseId);
  
  if (caseEvents.length === 0) {
    return null;
  }
  
  caseEvents.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  
  const startTime = caseEvents[0].timestamp;
  const endTime = caseEvents[caseEvents.length - 1].timestamp;
  
  const startDate = new Date(startTime);
  const endDate = new Date(endTime);
  
  const duration = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24); // in days
  
  // Get variant ID
  const variantPath = caseEvents.map(e => e.activity).join(",");
  const allVariants = extractVariants(eventLog);
  const variant = allVariants.findIndex(v => v.path.join(",") === variantPath) + 1;
  
  return {
    caseId,
    startTime,
    endTime,
    duration,
    activities: caseEvents.length,
    variant,
    events: caseEvents
  };
};

// Format duration in days, hours, minutes
export const formatDuration = (durationInDays: number): string => {
  if (durationInDays < 0) return "0m";
  
  const days = Math.floor(durationInDays);
  const hours = Math.floor((durationInDays - days) * 24);
  const minutes = Math.floor((durationInDays - days - hours / 24) * 24 * 60);
  
  if (days > 0) {
    return `${days}d ${hours}h`;
  } else if (hours > 0) {
    return `${hours}h ${minutes}m`;
  } else {
    return `${minutes}m`;
  }
};

// Get a sample CSV example
export const getSampleCSV = (): string => {
  return `case_id,activity,timestamp,resource,cost
case001,Create Application,2023-01-01T09:00:00,John,50
case001,Review Application,2023-01-02T14:30:00,Mary,100
case001,Request Additional Information,2023-01-03T11:00:00,Bob,30
case001,Review Application,2023-01-04T16:45:00,Mary,100
case001,Approve Application,2023-01-05T11:15:00,Bob,75
case002,Create Application,2023-01-03T10:20:00,John,50
case002,Review Application,2023-01-04T16:45:00,Mary,100
case002,Reject Application,2023-01-06T09:30:00,Bob,75
case003,Create Application,2023-01-07T08:15:00,John,50
case003,Review Application,2023-01-08T13:00:00,David,100
case003,Request Additional Information,2023-01-10T14:30:00,Mary,60
case003,Review Application,2023-01-12T11:45:00,Mary,100
case003,Approve Application,2023-01-15T10:00:00,Bob,75`;
};
