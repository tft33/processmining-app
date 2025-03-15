import { 
  EventLogEntry, 
  ProcessMap, 
  ProcessNode, 
  ProcessEdge,
  Metrics,
  Variant,
  CaseDetails,
  ColumnMapping,
  ActivityColor,
  VariantCluster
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
export const generateProcessMap = (eventLog: EventLogEntry[], variants?: Variant[]): ProcessMap => {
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

  // Add variant information to edges if provided
  if (variants && variants.length > 0) {
    // Create a map of variant IDs for quick lookup
    const variantIdMap = new Map<string, number[]>();
    
    variants.forEach(variant => {
      const path = variant.path;
      
      // Add connections from start to first activity and between activities
      for (let i = 0; i < path.length - 1; i++) {
        const source = i === 0 ? "start" : path[i];
        const target = path[i];
        const edgeId = `${source}-${target}`;
        
        if (!variantIdMap.has(edgeId)) {
          variantIdMap.set(edgeId, []);
        }
        variantIdMap.get(edgeId)?.push(variant.id);
        
        // Add regular activity connections
        if (i < path.length - 1) {
          const activityEdgeId = `${path[i]}-${path[i + 1]}`;
          if (!variantIdMap.has(activityEdgeId)) {
            variantIdMap.set(activityEdgeId, []);
          }
          variantIdMap.get(activityEdgeId)?.push(variant.id);
        }
      }
      
      // Add connection from last activity to end
      const lastActivity = path[path.length - 1];
      const endEdgeId = `${lastActivity}-end`;
      if (!variantIdMap.has(endEdgeId)) {
        variantIdMap.set(endEdgeId, []);
      }
      variantIdMap.get(endEdgeId)?.push(variant.id);
    });
    
    // Add variant IDs to edges
    Object.values(edges).forEach(edge => {
      edge.variantIds = variantIdMap.get(edge.id) || [];
    });
  }
  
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
  
  // Calculate case durations and prepare for control chart
  const caseDurations: { caseId: string; duration: number; index: number }[] = [];
  
  Object.entries(caseEvents).forEach(([caseId, events], index) => {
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
    
    caseDurations.push({
      caseId,
      duration,
      index
    });
  });
  
  // Calculate avg and median durations
  const durations = caseDurations.map(item => item.duration);
  const avgCaseDuration = durations.length === 0 
    ? 0 
    : durations.reduce((sum, duration) => sum + duration, 0) / durations.length;
  
  const sortedDurations = [...durations].sort((a, b) => a - b);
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
  
  // Calculate control limits for case durations
  const mean = avgCaseDuration;
  const variance = durations.reduce((sum, d) => sum + Math.pow(d - mean, 2), 0) / durations.length;
  const stdDev = Math.sqrt(variance);
  const ucl = mean + 3 * stdDev;
  const lcl = Math.max(0, mean - 3 * stdDev); // LCL can't be negative for durations
  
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
    reworkPercentage,
    caseDurations: caseDurations,
    controlLimits: {
      mean,
      ucl,
      lcl
    }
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

// Calculate case durations and return in a structured format
export const calculateCaseDurations = (eventLog: EventLogEntry[]): { caseId: string; duration: number; index: number }[] => {
  const caseEvents: Record<string, EventLogEntry[]> = {};
  
  // Group events by case
  eventLog.forEach(entry => {
    if (!caseEvents[entry.caseId]) {
      caseEvents[entry.caseId] = [];
    }
    caseEvents[entry.caseId].push(entry);
  });
  
  // Calculate durations
  const caseDurations: { caseId: string; duration: number; index: number }[] = [];
  
  Object.entries(caseEvents).forEach(([caseId, events], index) => {
    events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    
    if (events.length < 2) return; // Need at least 2 events to calculate duration
    
    const startTime = new Date(events[0].timestamp).getTime();
    const endTime = new Date(events[events.length - 1].timestamp).getTime();
    const duration = (endTime - startTime) / (1000 * 60 * 60 * 24); // in days
    
    caseDurations.push({
      caseId,
      duration,
      index
    });
  });
  
  return caseDurations;
};

// Get consistent colors and abbreviations for activities
export const getActivityColors = (eventLog: EventLogEntry[]): ActivityColor[] => {
  // Extract unique activities
  const uniqueActivities = Array.from(new Set(eventLog.map(e => e.activity)));
  
  // Color palette
  const colors = [
    "#3b82f6", // blue
    "#ef4444", // red
    "#22c55e", // green
    "#eab308", // yellow
    "#a855f7", // purple
    "#f97316", // orange
    "#06b6d4", // cyan
    "#ec4899", // pink
    "#78716c", // stone
    "#6366f1", // indigo
    "#14b8a6", // teal
    "#d946ef", // fuchsia
    "#f43f5e", // rose
    "#8b5cf6", // violet
    "#10b981", // emerald
    "#84cc16", // lime
  ];
  
  // Generate abbreviation based on activity label
  const generateAbbreviation = (activity: string): string => {
    const words = activity.split(/\s+/);
    
    if (words.length === 1) {
      // Single word - take first 3 chars or all if shorter
      return activity.substring(0, 3).toUpperCase();
    } else if (words.length === 2) {
      // Two words - take first 2 chars from each
      return (words[0].substring(0, 2) + words[1].substring(0, 2)).toUpperCase();
    } else if (words.length === 3) {
      // Three words - take 2 chars from first, 1 char from second and third
      return (words[0].substring(0, 2) + words[1].substring(0, 1) + words[2].substring(0, 1)).toUpperCase();
    } else {
      // Four or more words - take first char from each (up to 4)
      return words.slice(0, 4).map(word => word.substring(0, 1)).join("").toUpperCase();
    }
  };
  
  // Assign colors and abbreviations
  return uniqueActivities.map((activity, index) => ({
    activity,
    color: colors[index % colors.length],
    abbreviation: generateAbbreviation(activity)
  }));
};

// Filter process map by activities
export const filterProcessMapByActivities = (processMap: ProcessMap, selectedActivities: string[]): ProcessMap => {
  // Filter nodes to include only selected activities + start/end
  const filteredNodes = processMap.nodes.filter(node => 
    node.type === 'start' || node.type === 'end' || selectedActivities.includes(node.id)
  );
  
  // Get IDs of all nodes that remain in the filtered map
  const remainingNodeIds = new Set(filteredNodes.map(node => node.id));
  
  // Filter edges to only include connections between remaining nodes
  const filteredEdges = processMap.edges.filter(edge => 
    remainingNodeIds.has(edge.source) && remainingNodeIds.has(edge.target)
  );
  
  return {
    nodes: filteredNodes,
    edges: filteredEdges
  };
};

// Filter process map by variants
export const filterProcessMapByVariants = (processMap: ProcessMap, selectedVariantIds: number[]): ProcessMap => {
  if (!selectedVariantIds.length) {
    return processMap; // If no variants selected, return original map
  }
  
  // Keep all nodes but filter edges
  const filteredEdges = processMap.edges.filter(edge => {
    // If edge has no variant information, keep it
    if (!edge.variantIds || edge.variantIds.length === 0) return true;
    
    // Check if any selected variant uses this edge
    return edge.variantIds.some(id => selectedVariantIds.includes(id));
  });
  
  // Get all node IDs that are used in filtered edges
  const usedNodeIds = new Set<string>();
  filteredEdges.forEach(edge => {
    usedNodeIds.add(edge.source);
    usedNodeIds.add(edge.target);
  });
  
  // Filter nodes to only include those that are used in filtered edges
  const filteredNodes = processMap.nodes.filter(node => usedNodeIds.has(node.id));
  
  return {
    nodes: filteredNodes,
    edges: filteredEdges
  };
};

// Cluster variants using a simple clustering algorithm
export const clusterVariants = (variants: Variant[], numClusters: number): VariantCluster[] => {
  // If there are fewer variants than requested clusters, return one cluster per variant
  if (variants.length <= numClusters) {
    return variants.map((variant, index) => ({
      id: index + 1,
      variants: [variant.id],
      count: variant.count,
      percentage: variant.percentage,
      centroids: [variant.path.join(",")]
    }));
  }
  
  // Calculate similarity between two activity sequences using Levenshtein distance
  const calculateSimilarity = (path1: string[], path2: string[]): number => {
    const matrix: number[][] = [];
    
    // Initialize matrix
    for (let i = 0; i <= path1.length; i++) {
      matrix[i] = [i];
    }
    
    for (let j = 0; j <= path2.length; j++) {
      matrix[0][j] = j;
    }
    
    // Fill matrix
    for (let i = 1; i <= path1.length; i++) {
      for (let j = 1; j <= path2.length; j++) {
        const cost = path1[i - 1] === path2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1, // deletion
          matrix[i][j - 1] + 1, // insertion
          matrix[i - 1][j - 1] + cost // substitution
        );
      }
    }
    
    // Convert distance to similarity (0-1)
    const maxLength = Math.max(path1.length, path2.length);
    const distance = matrix[path1.length][path2.length];
    return 1 - (distance / maxLength);
  };
  
  // Sort variants by count (most frequent first)
  const sortedVariants = [...variants].sort((a, b) => b.count - a.count);
  
  // Initialize clusters with most frequent variants as centroids
  const clusters: VariantCluster[] = [];
  for (let i = 0; i < numClusters; i++) {
    if (i < sortedVariants.length) {
      clusters.push({
        id: i + 1,
        variants: [sortedVariants[i].id],
        count: sortedVariants[i].count,
        percentage: sortedVariants[i].percentage,
        centroids: [sortedVariants[i].path.join(",")]
      });
    }
  }
  
  // Assign remaining variants to clusters
  for (let i = numClusters; i < sortedVariants.length; i++) {
    const variant = sortedVariants[i];
    let bestCluster = 0;
    let bestSimilarity = -1;
    
    // Find the most similar cluster
    for (let j = 0; j < clusters.length; j++) {
      const cluster = clusters[j];
      const centroidPath = cluster.centroids![0].split(",");
      const similarity = calculateSimilarity(variant.path, centroidPath);
      
      if (similarity > bestSimilarity) {
        bestSimilarity = similarity;
        bestCluster = j;
      }
    }
    
    // Add variant to the best cluster
    clusters[bestCluster].variants.push(variant.id);
    clusters[bestCluster].count += variant.count;
    clusters[bestCluster].percentage += variant.percentage;
  }
  
  // Recalculate percentages
  const totalCases = variants.reduce((sum, v) => sum + v.count, 0);
  clusters.forEach(cluster => {
    cluster.percentage = (cluster.count / totalCases) * 100;
  });
  
  return clusters;
};

// Get case to variant mapping
export const getCaseVariantMap = (eventLog: EventLogEntry[], variants: Variant[]): Map<string, number> => {
  const caseActivities: Record<string, string[]> = {};
  
  // Group events by case
  eventLog.forEach(entry => {
    if (!caseActivities[entry.caseId]) {
      caseActivities[entry.caseId] = [];
    }
    caseActivities[entry.caseId].push(entry.activity);
  });
  
  // Create a map of variant paths to variant IDs for quick lookup
  const variantPathMap = new Map<string, number>();
  variants.forEach(variant => {
    variantPathMap.set(variant.path.join(","), variant.id);
  });
  
  // Map cases to variants
  const caseVariantMap = new Map<string, number>();
  
  Object.entries(caseActivities).forEach(([caseId, activities]) => {
    const path = activities.join(",");
    const variantId = variantPathMap.get(path);
    
    if (variantId !== undefined) {
      caseVariantMap.set(caseId, variantId);
    }
  });
  
  return caseVariantMap;
};

// Generate CSV data for case-variant-cluster mapping
export const generateCaseVariantClusterData = (
  caseVariantMap: Map<string, number>,
  clusters: VariantCluster[]
): string[] => {
  // Create a map of variant IDs to cluster IDs
  const variantClusterMap = new Map<number, number>();
  
  clusters.forEach(cluster => {
    cluster.variants.forEach(variantId => {
      variantClusterMap.set(variantId, cluster.id);
    });
  });
  
  // Generate CSV rows
  const rows: string[] = [];
  
  caseVariantMap.forEach((variantId, caseId) => {
    const clusterId = variantClusterMap.get(variantId);
    if (clusterId !== undefined) {
      rows.push(`${caseId},${variantId},${clusterId}`);
    }
  });
  
  return rows;
};
