import React, { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  ZoomInIcon, 
  ZoomOutIcon, 
  RefreshCwIcon, 
  DownloadIcon, 
  ArrowDownIcon, 
  ArrowRightIcon,
  FilterIcon,
  LayersIcon,
  SlidersHorizontalIcon,
  BarChart,
  GroupIcon,
  MaximizeIcon,
  FileTextIcon
} from "lucide-react";
import { ProcessMap as ProcessMapType, ProcessNode, ProcessEdge, Variant, ActivityColor, VariantCluster } from "@/types";
import { 
  generateProcessMap, 
  extractVariants, 
  getActivityColors,
  filterProcessMapByVariants,
  filterProcessMapByActivities,
  clusterVariants
} from "@/utils/processData";
import { EventLogEntry } from "@/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";

interface ProcessMapProps {
  eventLog: EventLogEntry[];
}

// Extended ProcessNode interface to include both event and case counts
interface ExtendedProcessNode extends ProcessNode {
  eventCount: number;
  caseCount: number;
}

// Extended ProcessEdge interface to include both event and case counts
interface ExtendedProcessEdge extends ProcessEdge {
  eventCount: number;
  caseCount: number;
  isBackEdge?: boolean;
  isDeviation?: boolean;
  deviationScore?: number;
}

// Extended ProcessMap interface 
interface ExtendedProcessMap {
  nodes: ExtendedProcessNode[];
  edges: ExtendedProcessEdge[];
}

type FlowDirection = "top-to-bottom" | "left-to-right";
type CountType = "event" | "case";

const ProcessMap: React.FC<ProcessMapProps> = ({ eventLog }) => {
  const [processMap, setProcessMap] = useState<ExtendedProcessMap | null>(null);
  const [originalMap, setOriginalMap] = useState<ExtendedProcessMap | null>(null);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [svgContent, setSvgContent] = useState("");
  const [flowDirection, setFlowDirection] = useState<FlowDirection>("top-to-bottom");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [selectedVariants, setSelectedVariants] = useState<number[]>([]);
  const [activityColors, setActivityColors] = useState<ActivityColor[]>([]);
  const [selectedActivities, setSelectedActivities] = useState<string[]>([]);
  const [pathThreshold, setPathThreshold] = useState(0);
  const [maxPathCount, setMaxPathCount] = useState(0);
  const [countType, setCountType] = useState<CountType>("event");
  
  // Add state for clusters
  const [clusters, setClusters] = useState<VariantCluster[]>([]);
  const [selectedClusters, setSelectedClusters] = useState<number[]>([]);
  const [numClusters, setNumClusters] = useState(5); // Default number of clusters
  
  // Panning state
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  
  const NODE_RADIUS = 20; // Smaller nodes
  
  const NODE_COLORS = {
    start: "#22c55e", // Green
    activity: "#3b82f6", // Blue
    end: "#ef4444", // Red
  };
  
  // Mouse event handlers for panning
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Only set dragging when left mouse button is pressed
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
      
      // Change cursor style during dragging
      const container = document.getElementById("process-map-container");
      if (container) {
        container.style.cursor = "grabbing";
      }
      
      // Prevent text selection during drag
      e.preventDefault();
    }
  };
  
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    
    // Calculate how far the mouse has moved since the drag start
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    
    // Update the pan offset with boundary constraints
    // Prevent excessive panning away from the map
    const maxPanDistance = Math.max(dimensions.width, dimensions.height) * 2;
    
    setPanOffset(prev => {
      const newX = prev.x + dx / zoom;
      const newY = prev.y + dy / zoom;
      
      // Apply constraints to avoid excessive panning
      return { 
        x: Math.max(-maxPanDistance, Math.min(maxPanDistance, newX)), 
        y: Math.max(-maxPanDistance, Math.min(maxPanDistance, newY))
      };
    });
    
    setDragStart({ x: e.clientX, y: e.clientY });
    
    // Prevent text selection during drag
    e.preventDefault();
  };
  
  const handleMouseUp = () => {
    setIsDragging(false);
    
    // Reset cursor style
    const container = document.getElementById("process-map-container");
    if (container) {
      container.style.cursor = "grab";
    }
  };
  
  const handleMouseLeave = () => {
    if (isDragging) {
      setIsDragging(false);
      
      // Reset cursor style
      const container = document.getElementById("process-map-container");
      if (container) {
        container.style.cursor = "grab";
      }
    }
  };
  
  // Reset pan when zoom changes
  const resetPan = () => {
    setPanOffset({ x: 0, y: 0 });
  };
  
  // Handle mouse wheel zooming
  const handleMouseWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    
    // Get the container and its dimensions
    const container = document.getElementById("process-map-container");
    if (!container) return;
    
    // Apply less sensitivity by reducing the delta
    const reducedDelta = e.deltaY * 0.4; // Reduce sensitivity by 60%
    
    // Exit if the wheel movement is too small after sensitivity reduction
    if (Math.abs(reducedDelta) < 2) return;
    
    const containerRect = container.getBoundingClientRect();
    
    // Calculate mouse position relative to the container
    const mouseX = e.clientX - containerRect.left;
    const mouseY = e.clientY - containerRect.top;
    
    // Convert mouse position to SVG coordinates (accounting for current zoom and pan)
    const svgX = (mouseX / zoom) - panOffset.x;
    const svgY = (mouseY / zoom) - panOffset.y;
    
    // More conservative zoom factors (5% change instead of 10%)
    const zoomFactor = reducedDelta < 0 ? 1.05 : 0.95; // Zoom in or out by 5%
    
    // Calculate new zoom level (with limits)
    const newZoom = Math.min(Math.max(0.3, zoom * zoomFactor), 3);
    
    // If zoom didn't change (due to limits), exit
    if (newZoom === zoom) return;
    
    // Calculate new pan offset to keep the point under the cursor fixed
    const newPanOffsetX = svgX - (mouseX / newZoom);
    const newPanOffsetY = svgY - (mouseY / newZoom);
    
    // Update state with new zoom and pan values
    setZoom(newZoom);
    setPanOffset({ 
      x: newPanOffsetX, 
      y: newPanOffsetY 
    });
  };
  
  useEffect(() => {
    setLoading(true);
    
    try {
      // Extract variants first for filtering
      const extractedVariants = extractVariants(eventLog);
      
      // Sort by count (most frequent first)
      extractedVariants.sort((a, b) => b.count - a.count);
      
      // Set numbered variants
      const numberedVariants = extractedVariants.map((v, index) => ({
        ...v,
        id: index + 1
      }));
      
      setVariants(numberedVariants);
      
      // By default, select top 10 variants
      const topVariantIds = numberedVariants.slice(0, 10).map(v => v.id);
      setSelectedVariants(topVariantIds);
      
      // Get consistent activity colors and abbreviations
      const colors = getActivityColors(eventLog);
      setActivityColors(colors);
      
      // Generate extended process map with both event and case counts
      const fullMap = generateExtendedProcessMap(eventLog, numberedVariants);
      setOriginalMap(fullMap);
      
      // Find the maximum path count for threshold based on current count type
      const maxCount = Math.max(...fullMap.edges.map(edge => 
        countType === 'event' ? edge.eventCount : edge.caseCount
      ));
      setMaxPathCount(maxCount);
      setPathThreshold(0); // Default to showing all paths
      
      // By default, select all activities
      const allActivities = Array.from(new Set(eventLog.map(e => e.activity)));
      setSelectedActivities(allActivities);
      
      // Generate variant clusters
      const generatedClusters = clusterVariants(numberedVariants, numClusters);
      setClusters(generatedClusters);
      
      // By default, no clusters are selected (keeping the top 10 variants already set above)
      setSelectedClusters([]);
    } catch (error) {
      console.error("Error generating initial process map data:", error);
    } finally {
      setLoading(false);
    }
  }, [eventLog, numClusters]);
  
  // Generate an extended process map with both event and case counts
  const generateExtendedProcessMap = (eventLog: EventLogEntry[], variants: Variant[]): ExtendedProcessMap => {
    // Create a map to track cases for each node and edge
    const nodeCasesMap: Record<string, Set<string>> = {};
    const edgeCasesMap: Record<string, Set<string>> = {};
    
    // Create maps to track event counts
    const nodeEventCountMap: Record<string, number> = {};
    const edgeEventCountMap: Record<string, number> = {};
    
    // Create map to track variant IDs for each edge
    const edgeVariantsMap: Record<string, Set<number>> = {};
    
    // Process the event log
    const caseActivities: Record<string, string[]> = {};
    
    // Group activities by case
    eventLog.forEach(event => {
      if (!caseActivities[event.caseId]) {
        caseActivities[event.caseId] = [];
      }
      caseActivities[event.caseId].push(event.activity);
    });
    
    // Process each case to count events and track unique cases
    Object.entries(caseActivities).forEach(([caseId, activities]) => {
      // Add start node
      const startNodeId = 'start';
      if (!nodeCasesMap[startNodeId]) {
        nodeCasesMap[startNodeId] = new Set();
        nodeEventCountMap[startNodeId] = 0;
      }
      nodeCasesMap[startNodeId].add(caseId);
      nodeEventCountMap[startNodeId]++;
      
      // Process each activity in the case
      activities.forEach((activity, index) => {
        // Add node for current activity
        if (!nodeCasesMap[activity]) {
          nodeCasesMap[activity] = new Set();
          nodeEventCountMap[activity] = 0;
        }
        nodeCasesMap[activity].add(caseId);
        nodeEventCountMap[activity]++;
        
        // Create edge from previous activity (or start) to current
        const sourceId = index === 0 ? startNodeId : activities[index - 1];
        const targetId = activity;
        const edgeId = `${sourceId}->${targetId}`;
        
        if (!edgeCasesMap[edgeId]) {
          edgeCasesMap[edgeId] = new Set();
          edgeEventCountMap[edgeId] = 0;
          edgeVariantsMap[edgeId] = new Set();
        }
        edgeCasesMap[edgeId].add(caseId);
        edgeEventCountMap[edgeId]++;
      });
      
      // Add end node
      const endNodeId = 'end';
      if (!nodeCasesMap[endNodeId]) {
        nodeCasesMap[endNodeId] = new Set();
        nodeEventCountMap[endNodeId] = 0;
      }
      nodeCasesMap[endNodeId].add(caseId);
      nodeEventCountMap[endNodeId]++;
      
      // Create edge from last activity to end
      if (activities.length > 0) {
        const sourceId = activities[activities.length - 1];
        const edgeId = `${sourceId}->${endNodeId}`;
        
        if (!edgeCasesMap[edgeId]) {
          edgeCasesMap[edgeId] = new Set();
          edgeEventCountMap[edgeId] = 0;
          edgeVariantsMap[edgeId] = new Set();
        }
        edgeCasesMap[edgeId].add(caseId);
        edgeEventCountMap[edgeId]++;
      }
    });
    
    // Now associate variants with edges based on their paths
    variants.forEach(variant => {
      const variantPath = variant.path;
      
      // Connect start to first activity
      if (variantPath.length > 0) {
        const edgeId = `start->${variantPath[0]}`;
        if (edgeCasesMap[edgeId]) {
          if (!edgeVariantsMap[edgeId]) {
            edgeVariantsMap[edgeId] = new Set();
          }
          edgeVariantsMap[edgeId].add(variant.id);
        }
      }
      
      // Connect activities in sequence
      for (let i = 0; i < variantPath.length - 1; i++) {
        const edgeId = `${variantPath[i]}->${variantPath[i + 1]}`;
        if (edgeCasesMap[edgeId]) {
          if (!edgeVariantsMap[edgeId]) {
            edgeVariantsMap[edgeId] = new Set();
          }
          edgeVariantsMap[edgeId].add(variant.id);
        }
      }
      
      // Connect last activity to end
      if (variantPath.length > 0) {
        const edgeId = `${variantPath[variantPath.length - 1]}->end`;
        if (edgeCasesMap[edgeId]) {
          if (!edgeVariantsMap[edgeId]) {
            edgeVariantsMap[edgeId] = new Set();
          }
          edgeVariantsMap[edgeId].add(variant.id);
        }
      }
    });
    
    // Create nodes with both count types
    const nodes: ExtendedProcessNode[] = [
      {
        id: 'start',
        label: 'Start',
        type: 'start',
        count: countType === 'event' ? nodeEventCountMap['start'] : nodeCasesMap['start']?.size || 0,
        eventCount: nodeEventCountMap['start'] || 0,
        caseCount: nodeCasesMap['start']?.size || 0
      },
      ...Object.keys(nodeCasesMap)
        .filter(id => id !== 'start' && id !== 'end')
        .map(id => ({
          id,
          label: id,
          type: 'activity' as const,
          count: countType === 'event' ? nodeEventCountMap[id] : nodeCasesMap[id]?.size || 0,
          eventCount: nodeEventCountMap[id] || 0,
          caseCount: nodeCasesMap[id]?.size || 0
        })),
      {
        id: 'end',
        label: 'End',
        type: 'end' as const,
        count: countType === 'event' ? nodeEventCountMap['end'] : nodeCasesMap['end']?.size || 0,
        eventCount: nodeEventCountMap['end'] || 0,
        caseCount: nodeCasesMap['end']?.size || 0
      }
    ];
    
    // Create edges with both count types
    const edges: ExtendedProcessEdge[] = Object.keys(edgeCasesMap).map(edgeId => {
      const [source, target] = edgeId.split('->');
      return {
        id: edgeId,
        source,
        target,
        count: countType === 'event' ? edgeEventCountMap[edgeId] : edgeCasesMap[edgeId]?.size || 0,
        eventCount: edgeEventCountMap[edgeId] || 0,
        caseCount: edgeCasesMap[edgeId]?.size || 0,
        variantIds: Array.from(edgeVariantsMap[edgeId] || new Set())
      };
    });
    
    return { nodes, edges };
  };
  
  // Effect to handle filtering and map generation
  useEffect(() => {
    if (!originalMap) return;
    
    try {
      setLoading(true);
      
      // First determine which variants are selected through direct selection or cluster selection
      let effectiveSelectedVariants = [...selectedVariants];
      
      // If any clusters are selected, add their variants to the effective selected variants
      if (selectedClusters.length > 0) {
        const variantsFromClusters = new Set<number>(effectiveSelectedVariants);
        clusters
          .filter(cluster => selectedClusters.includes(cluster.id))
          .forEach(cluster => {
            cluster.variants.forEach(variantId => {
              variantsFromClusters.add(variantId);
            });
          });
        effectiveSelectedVariants = Array.from(variantsFromClusters);
      }
      
      // Apply variant filtering with the effective variants
      let filteredMap = filterExtendedProcessMapByVariants(originalMap, effectiveSelectedVariants);
      
      // Apply activity filtering
      filteredMap = filterExtendedProcessMapByActivities(filteredMap, selectedActivities);
      
      // Apply path threshold filtering
      if (pathThreshold > 0) {
        // First filter edges based on threshold - make it inclusive (>= instead of >)
        const filteredEdges = filteredMap.edges.filter(edge => {
          const edgeCount = countType === 'event' ? edge.eventCount : edge.caseCount;
          return edgeCount >= pathThreshold;
        });
        
        // Then collect node IDs that are still used in the remaining edges
        const usedNodeIds = new Set<string>();
        filteredEdges.forEach(edge => {
          usedNodeIds.add(edge.source);
          usedNodeIds.add(edge.target);
        });
        
        // Filter nodes to only keep those still connected by edges
        const filteredNodes = filteredMap.nodes.filter(node => usedNodeIds.has(node.id));
        
        filteredMap = {
          nodes: filteredNodes,
          edges: filteredEdges
        };
      }
      
      // Update counts based on count type
      filteredMap.nodes.forEach(node => {
        node.count = countType === 'event' ? node.eventCount : node.caseCount;
      });
      
      filteredMap.edges.forEach(edge => {
        edge.count = countType === 'event' ? edge.eventCount : edge.caseCount;
      });
      
      // Calculate positions
      const positionedMap = positionNodesTopological(filteredMap, flowDirection);
      
      setProcessMap(positionedMap);
      
      // Generate SVG
      const svgOutput = generateSvg(positionedMap);
      setSvgContent(svgOutput);
    } catch (error) {
      console.error("Error filtering process map:", error);
    } finally {
      setLoading(false);
    }
  }, [originalMap, selectedVariants, selectedActivities, pathThreshold, flowDirection, dimensions.width, dimensions.height, zoom, countType, panOffset, clusters, selectedClusters]);
  
  // Filter process map by variants
  const filterExtendedProcessMapByVariants = (map: ExtendedProcessMap, variantIds: number[]): ExtendedProcessMap => {
    if (variantIds.length === 0 || !map) {
      return { nodes: [], edges: [] };
    }
    
    // If all variants are selected, return original map
    if (variantIds.length === variants.length) {
      return map;
    }
    
    // Filter and recalculate edge counts based on selected variants
    const filteredEdges = map.edges.map(edge => {
      const edgeVariants = edge.variantIds || [];
      const selectedEdgeVariants = edgeVariants.filter(id => variantIds.includes(id));
      
      if (selectedEdgeVariants.length === 0) {
        return null; // This edge has no selected variants
      }
      
      // Instead of trying to sum variant counts directly, we'll calculate
      // a proportion of the original edge counts based on selected variants
      const selectedRatio = selectedEdgeVariants.length / edgeVariants.length;
      
      // Apply ratio to calculate new counts
      const eventCount = Math.round(edge.eventCount * selectedRatio);
      const caseCount = Math.round(edge.caseCount * selectedRatio);
      
      // Return a new edge object with updated counts
      return {
        ...edge,
        eventCount,
        caseCount,
        count: countType === 'event' ? eventCount : caseCount
      };
    }).filter((edge): edge is ExtendedProcessEdge => edge !== null);
    
    // Collect all node IDs that are used in the filtered edges
    const usedNodeIds = new Set<string>();
    filteredEdges.forEach(edge => {
      usedNodeIds.add(edge.source);
      usedNodeIds.add(edge.target);
    });
    
    // Filter nodes and recalculate their counts
    const filteredNodes = map.nodes.filter(node => usedNodeIds.has(node.id)).map(node => {
      // For each node, recalculate counts based on the connected edges
      const incomingEdges = filteredEdges.filter(edge => edge.target === node.id);
      const outgoingEdges = filteredEdges.filter(edge => edge.source === node.id);
      
      // For special nodes like start and end, use the connected edges
      if (node.id === 'start') {
        // Start node count is based on outgoing edges
        const eventCount = outgoingEdges.reduce((sum, edge) => sum + edge.eventCount, 0);
        const caseCount = outgoingEdges.reduce((sum, edge) => sum + edge.caseCount, 0);
        return {
          ...node,
          eventCount,
          caseCount,
          count: countType === 'event' ? eventCount : caseCount
        };
      } else if (node.id === 'end') {
        // End node count is based on incoming edges
        const eventCount = incomingEdges.reduce((sum, edge) => sum + edge.eventCount, 0);
        const caseCount = incomingEdges.reduce((sum, edge) => sum + edge.caseCount, 0);
        return {
          ...node,
          eventCount,
          caseCount,
          count: countType === 'event' ? eventCount : caseCount
        };
      }
      
      // For regular nodes, we need to approximate
      // We'll use the maximum of incoming or outgoing edge totals
      const incomingEventCount = incomingEdges.reduce((sum, edge) => sum + edge.eventCount, 0);
      const outgoingEventCount = outgoingEdges.reduce((sum, edge) => sum + edge.eventCount, 0);
      const incomingCaseCount = incomingEdges.reduce((sum, edge) => sum + edge.caseCount, 0);
      const outgoingCaseCount = outgoingEdges.reduce((sum, edge) => sum + edge.caseCount, 0);
      
      // Use the maximum for consistency
      const eventCount = Math.max(incomingEventCount, outgoingEventCount);
      const caseCount = Math.max(incomingCaseCount, outgoingCaseCount);
      
      return {
        ...node,
        eventCount,
        caseCount,
        count: countType === 'event' ? eventCount : caseCount
      };
    });
    
    return {
      nodes: filteredNodes,
      edges: filteredEdges
    };
  };
  
  // Filter process map by activities, but preserve both count types
  const filterExtendedProcessMapByActivities = (map: ExtendedProcessMap, activityIds: string[]): ExtendedProcessMap => {
    if (activityIds.length === 0 || !map) {
      return { nodes: [], edges: [] };
    }
    
    // Include start and end nodes always
    const allowedIds = [...activityIds, 'start', 'end'];
    
    // Filter nodes based on selected activities
    const filteredNodes = map.nodes.filter(node => allowedIds.includes(node.id));
    
    // Filter edges based on selected activities
    const filteredEdges = map.edges.filter(edge => 
      allowedIds.includes(edge.source) && allowedIds.includes(edge.target)
    );
    
    return { nodes: filteredNodes, edges: filteredEdges };
  };
  
  // Calculate edge width based on count
  const calculateEdgeWidth = (count: number, maxCount: number) => {
    const minWidth = 1.5;
    const maxWidth = 8;
    if (maxCount === 0) return minWidth;
    return minWidth + ((count / maxCount) * (maxWidth - minWidth));
  };
  
  // Calculate node size based on count and label
  const calculateNodeSize = (node: ExtendedProcessNode, maxCount: number) => {
    const baseWidth = node.type === 'activity' ? 140 : 80;
    const baseHeight = 40;
    
    if (maxCount === 0) return { width: baseWidth, height: baseHeight };
    
    // Scale slightly based on count
    const scaleFactor = 1 + ((node.count / maxCount) * 0.2);
    
    return {
      width: baseWidth * scaleFactor,
      height: baseHeight
    };
  };
  
  // Generate SVG content
  const generateSvg = (map: ExtendedProcessMap) => {
    // Find max counts for scaling based on the selected count type
    const maxNodeCount = Math.max(...map.nodes.map(node => node.count));
    const maxEdgeCount = Math.max(...map.edges.map(edge => edge.count));
    
    const svgWidth = dimensions.width;
    const svgHeight = dimensions.height;
    
    // Find the main path edges (highest frequency)
    const sortedEdges = [...map.edges].sort((a, b) => b.count - a.count);
    const topEdgeCount = sortedEdges.length > 0 ? sortedEdges[0].count : 0;
    
    // Collection to track all pill positions to prevent overlaps
    const pillPositions: Array<{x: number, y: number, width: number, height: number, count: number}> = [];
    
    // Function to check if two rectangles overlap
    const doRectanglesOverlap = (rect1: {x: number, y: number, width: number, height: number}, 
                                rect2: {x: number, y: number, width: number, height: number}, 
                                padding = 5) => {
      return !(
        rect1.x + rect1.width + padding < rect2.x || 
        rect1.x > rect2.x + rect2.width + padding || 
        rect1.y + rect1.height + padding < rect2.y || 
        rect1.y > rect2.y + rect2.height + padding
      );
    };
    
    // Function to generate multiple potential positions for a pill along a path
    const generatePillPositions = (
      sourceX: number, sourceY: number, 
      targetX: number, targetY: number,
      controlPoints: {x1?: number, y1?: number, x2?: number, y2?: number} = {},
      isQuadratic = false, isSelfLoop = false, loopSize = 0
    ) => {
      const positions = [];
      
      // For self-loops, we already have a special position
      if (isSelfLoop) {
        if (flowDirection === "top-to-bottom") {
          positions.push({ x: sourceX + loopSize, y: sourceY });
        } else {
          positions.push({ x: sourceX, y: sourceY + loopSize });
        }
        return positions;
      }
      
      // For normal paths, try several positions along the path
      const steps = [0.25, 0.5, 0.75]; // Try at 25%, 50%, and 75% along the path
      
      steps.forEach(t => {
        let x, y;
        
        if (controlPoints.x1 !== undefined && controlPoints.y1 !== undefined) {
          if (isQuadratic) {
            // Quadratic Bezier formula: B(t) = (1-t)²P₀ + 2(1-t)tP₁ + t²P₂
            const mt = 1 - t;
            x = mt * mt * sourceX + 2 * mt * t * controlPoints.x1 + t * t * targetX;
            y = mt * mt * sourceY + 2 * mt * t * controlPoints.y1 + t * t * targetY;
          } else if (controlPoints.x2 !== undefined && controlPoints.y2 !== undefined) {
            // Cubic Bezier formula: B(t) = (1-t)³P₀ + 3(1-t)²tP₁ + 3(1-t)t²P₂ + t³P₃
            const mt = 1 - t;
            x = mt * mt * mt * sourceX + 
                3 * mt * mt * t * controlPoints.x1 + 
                3 * mt * t * t * controlPoints.x2 + 
                t * t * t * targetX;
            y = mt * mt * mt * sourceY + 
                3 * mt * mt * t * controlPoints.y1 + 
                3 * mt * t * t * controlPoints.y2 + 
                t * t * t * targetY;
          } else {
            // Linear interpolation for straight lines
            x = sourceX + t * (targetX - sourceX);
            y = sourceY + t * (targetY - sourceY);
          }
        } else {
          // Linear interpolation for straight lines
          x = sourceX + t * (targetX - sourceX);
          y = sourceY + t * (targetY - sourceY);
        }
        
        positions.push({ x, y });
      });
      
      return positions;
    };
    
    // Draw edges first (so they appear behind nodes)
    let edgesSvg = "";
    // Store defs for animations and markers
    let svgDefs = `
      <defs>
        <filter id="card-shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.1" />
        </filter>
        <filter id="drop-shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="1" dy="1" stdDeviation="2" flood-opacity="0.2" />
        </filter>
    `;
    
    map.edges.forEach(edge => {
      const source = map.nodes.find(node => node.id === edge.source);
      const target = map.nodes.find(node => node.id === edge.target);
      
      if (!source || !target || source.x === undefined || source.y === undefined || 
          target.x === undefined || target.y === undefined) {
        return;
      }
      
      const sourceSize = calculateNodeSize(source, maxNodeCount);
      const targetSize = calculateNodeSize(target, maxNodeCount);
      
      // Calculate connection points on the edges of the cards
      let sourceX, sourceY, targetX, targetY;
      
      // Check if this is a self-loop (source and target are the same node)
      const isSelfLoop = source.id === target.id;
      
      // Direction from source to target
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      
      // For top-to-bottom layout
      if (flowDirection === "top-to-bottom") {
        // Source connects from bottom
        sourceX = source.x;
        sourceY = source.y + sourceSize.height / 2;
        
        // Target connects at top
        targetX = target.x;
        targetY = target.y - targetSize.height / 2;
      } else {
        // For left-to-right layout
        // Source connects from right side
        sourceX = source.x + sourceSize.width / 2;
        sourceY = source.y;
        
        // Target connects at left side
        targetX = target.x - targetSize.width / 2;
        targetY = target.y;
      }
      
      // Calculate distance for curve control
      const distance = Math.sqrt(Math.pow(targetX - sourceX, 2) + Math.pow(targetY - sourceY, 2));
      
      // Determine edge type
      const isBackEdge = edge.isBackEdge || false;
      const isDeviation = edge.isDeviation || false;
      const deviationScore = edge.deviationScore || 0;
      const isMainPath = !isBackEdge && !isDeviation;
      
      // Check if edge connects to start or end node
      const isStartEdge = source.id === 'start';
      const isEndEdge = target.id === 'end';
      const isActivityToActivity = !isStartEdge && !isEndEdge;
      
      // Determine curve type and control points
      let path = "";
      let controlPoint1X, controlPoint1Y, controlPoint2X, controlPoint2Y;
      let loopSize = 0; // Define for later use with self-loops
      
      // Calculate edge width - larger for more frequent paths
      const normalizedFrequency = edge.count / maxEdgeCount;
      const edgeWidth = Math.max(1.5, Math.min(8, 1.5 + normalizedFrequency * 6.5));
      
      // Ensure the path goes all the way to the marker for non-self-loops
      let finalTargetX = targetX;
      let finalTargetY = targetY;
      
      if (edge.source !== edge.target) { // Not a self-loop
        // Adjust the end point slightly to make room for the arrow marker
        if (flowDirection === "top-to-bottom") {
          // For vertical flow, pull back a bit on the y coordinate
          finalTargetY = targetY - Math.max(1, edgeWidth * 0.5);
        } else {
          // For horizontal flow, pull back a bit on the x coordinate
          finalTargetX = targetX - Math.max(1, edgeWidth * 0.5);
        }
      }
      
      // Now generate the path with the adjusted target coordinates
      if (isSelfLoop) {
        // Create a circular loop path for self-loops
        loopSize = Math.max(sourceSize.width, sourceSize.height) * 0.8;
        
        if (flowDirection === "top-to-bottom") {
          // Create loop from right side
          controlPoint1X = sourceX + loopSize;
          controlPoint1Y = sourceY - loopSize/2;
          controlPoint2X = sourceX + loopSize;
          controlPoint2Y = sourceY + loopSize/2;
        } else {
          // Create loop from bottom
          controlPoint1X = sourceX - loopSize/2;
          controlPoint1Y = sourceY + loopSize;
          controlPoint2X = sourceX + loopSize/2;
          controlPoint2Y = sourceY + loopSize;
        }
        
        path = `M${sourceX},${sourceY} C${controlPoint1X},${controlPoint1Y} ${controlPoint2X},${controlPoint2Y} ${targetX},${targetY}`;
      } else if (isBackEdge) {
        // For loop/back edges, create a pronounced curve
        // Use cubic bezier curve with two control points
        const curveMagnitude = 0.8 + deviationScore * 1.5; // More curve for less frequent loops
        
        if (flowDirection === "top-to-bottom") {
          // For vertical layout, create horizontal loop
          const side = sourceX > targetX ? 1 : -1;
          const xOffset = Math.min(distance * curveMagnitude, 180) * side;
          
          controlPoint1X = sourceX + xOffset * 0.7;
          controlPoint1Y = sourceY + distance * 0.2;
          controlPoint2X = targetX + xOffset;
          controlPoint2Y = targetY - distance * 0.2;
        } else {
          // For horizontal layout, create vertical loop
          const side = sourceY > targetY ? 1 : -1;
          const yOffset = Math.min(distance * curveMagnitude, 180) * side;
          
          controlPoint1X = sourceX + distance * 0.2;
          controlPoint1Y = sourceY + yOffset * 0.7;
          controlPoint2X = targetX - distance * 0.2;
          controlPoint2Y = targetY + yOffset;
        }
        
        path = `M${sourceX},${sourceY} C${controlPoint1X},${controlPoint1Y} ${controlPoint2X},${controlPoint2Y} ${finalTargetX},${finalTargetY}`;
      } else if (isDeviation) {
        // For deviation paths, create a more gentle curved path
        // Use quadratic bezier with a less steep curve
        const curveMagnitude = 0.4 + deviationScore * 0.8; // Reduced curve for deviation paths
        
        if (flowDirection === "top-to-bottom") {
          // Side offset based on relative positions with reduced angle
          const sideOffset = (sourceX - targetX) * 0.5;
          
          // Calculate control point with reduced sideOffset factor
          controlPoint1X = (sourceX + targetX) / 2 + sideOffset * 0.8;
          controlPoint1Y = sourceY + distance * 0.25; // Reduced vertical offset
          
          // Ensure control point stays on the same side of the Y-axis as the source and target
          const sourceTargetMidX = (sourceX + targetX) / 2;
          if ((sourceX < sourceTargetMidX && controlPoint1X > sourceTargetMidX) || 
              (sourceX > sourceTargetMidX && controlPoint1X < sourceTargetMidX)) {
            // If control point would cross the midpoint between source and target, limit it
            controlPoint1X = sourceTargetMidX + (sideOffset > 0 ? 1 : -1) * Math.min(Math.abs(sideOffset * 0.8), distance * 0.2);
          }
        } else {
          // Side offset based on relative positions with reduced angle
          const sideOffset = (sourceY - targetY) * 0.5;
          
          // Calculate control points with reduced factors
          controlPoint1X = sourceX + distance * 0.25; // Less horizontal offset
          controlPoint1Y = (sourceY + targetY) / 2 + sideOffset * 0.8;
          
          // Ensure control point stays on the same side of the X-axis as the source and target
          const sourceTargetMidY = (sourceY + targetY) / 2;
          if ((sourceY < sourceTargetMidY && controlPoint1Y > sourceTargetMidY) || 
              (sourceY > sourceTargetMidY && controlPoint1Y < sourceTargetMidY)) {
            // If control point would cross the midpoint between source and target, limit it
            controlPoint1Y = sourceTargetMidY + (sideOffset > 0 ? 1 : -1) * Math.min(Math.abs(sideOffset * 0.8), distance * 0.2);
          }
        }
        
        path = `M${sourceX},${sourceY} Q${controlPoint1X},${controlPoint1Y} ${finalTargetX},${finalTargetY}`;
      } else {
        // Main path (smooth curve)
        if (isStartEdge || isEndEdge) {
          // Straighter path for start/end edges
          path = `M${sourceX},${sourceY} L${finalTargetX},${finalTargetY}`;
        } else {
          // Subtle curve for main path
          const midX = (sourceX + finalTargetX) / 2;
          const midY = (sourceY + finalTargetY) / 2;
          path = `M${sourceX},${sourceY} Q${midX},${midY} ${finalTargetX},${finalTargetY}`;
        }
      }
      
      // Use the edge's color or calculate based on type
      let edgeColor;
      if (edge.color) {
        edgeColor = edge.color;
      } else if (isSelfLoop) {
        edgeColor = "#9333ea"; // Purple for self-loops
      } else if (isBackEdge) {
        edgeColor = "#ef4444"; // Red for loops
      } else if (isDeviation) {
        // Use a color gradient for deviations based on frequency
        const deviationColor = deviationScore > 0.7 
          ? "#f97316" // Orange for significant deviations
          : deviationScore > 0.4 
            ? "#fb923c" // Light orange for moderate deviations
            : "#9ca3af"; // Gray for minor deviations
        edgeColor = deviationColor;
      } else {
        // Main path - dark blue
        edgeColor = "#2563eb";
      }
      
      // CHANGE #3: Set dash array only for paths connecting to start/end nodes
      const dashArray = isStartEdge || isEndEdge ? "6,4" : "none";
      
      // Add edge to SVG
      edgesSvg += `
        <path id="path-${edge.id}" d="${path}" stroke="${edgeColor}" stroke-width="${edgeWidth}" fill="none" 
              opacity="0.8" stroke-dasharray="${dashArray}" stroke-linecap="round" 
              class="process-edge" />
      `;
      
      // Add arrowhead marker definition
      const arrowId = `arrowhead-${edge.id}`;
      // Reduce the scaling factor to make arrows smaller and proportional to edge width
      const arrowSize = Math.max(2, edgeWidth * 0.8);
      svgDefs += `
        <marker id="${arrowId}" markerWidth="${arrowSize * 2}" markerHeight="${arrowSize * 2}" 
                refX="${arrowSize * 1.8}" refY="${arrowSize}" orient="auto">
          <polygon points="0 0, ${arrowSize * 2} ${arrowSize}, 0 ${arrowSize * 2}" 
                   fill="${edgeColor}" stroke="none" />
        </marker>
      `;
      
      // Apply the marker to the path
      edgesSvg = edgesSvg.replace(`id="path-${edge.id}"`, 
                                `id="path-${edge.id}" marker-end="url(#${arrowId})"`);
      
      // Add animated dot on the path for activity-to-activity paths
      if (isActivityToActivity && !isBackEdge && !isSelfLoop) {
        // Create animation for the dot
        const dotRadius = Math.max(3.6, edgeWidth / 1.5 * 1.2); // Size the dot based on edge width, increased by 20%
        const dotColor = edgeColor;
        const animationDuration = Math.max(5, 8 - (edge.count / maxEdgeCount) * 4); // Faster for more frequent paths
        
        // Add animated dot
        edgesSvg += `
          <circle r="${dotRadius}" fill="${dotColor}">
            <animateMotion dur="${animationDuration}s" repeatCount="indefinite" path="${path}" />
          </circle>
        `;
      } else if (isSelfLoop) {
        // Add special animation for self-loops
        const dotRadius = Math.max(3.6, edgeWidth / 1.5 * 1.2); // Increased by 20%
        const dotColor = edgeColor;
        // Self-loops should be faster
        const animationDuration = Math.max(3, 5 - (edge.count / maxEdgeCount) * 2);
        
        edgesSvg += `
          <circle r="${dotRadius}" fill="${dotColor}">
            <animateMotion dur="${animationDuration}s" repeatCount="indefinite" path="${path}" />
          </circle>
        `;
      }
      
      // Add count pill on the path - smaller but still readable
      // Find a point along the path for the pill
      let pillX, pillY;
      
      // Calculate pill dimensions (even smaller)
      const pillWidth = Math.min(28, 18 + String(edge.count).length * 5);
      const pillHeight = 14;
      
      // Generate multiple potential positions
      const generatePositions = () => {
        // Array to hold position options
        const positions = [];
        
        // Try different positions along the path (25%, 50%, 75%)
        const positions_t = [0.25, 0.5, 0.75]; 
        
        if (isSelfLoop) {
          // For self-loops, keep the existing logic
          if (flowDirection === "top-to-bottom") {
            positions.push({ x: sourceX + loopSize, y: sourceY });
          } else {
            positions.push({ x: sourceX, y: sourceY + loopSize });
          }
        } else if (isBackEdge) {
          // For cubic bezier paths (back edges)
          // MODIFICATION: Use t-values that avoid the beginning segment of the path
          // Instead of [0.25, 0.5, 0.75], use [0.5, 0.65, 0.8] to stay away from the beginning
          const backEdgePositions_t = [0.5, 0.65, 0.8]; 
          
          for (const t of backEdgePositions_t) {
            // Cubic Bezier formula B(t) = (1-t)³P₀ + 3(1-t)²tP₁ + 3(1-t)t²P₂ + t³P₃
            const mt = 1 - t;
            const mt2 = mt * mt;
            const mt3 = mt2 * mt;
            const t2 = t * t;
            const t3 = t2 * t;
            
            const x = mt3 * sourceX + 
                      3 * mt2 * t * controlPoint1X + 
                      3 * mt * t2 * controlPoint2X + 
                      t3 * targetX;
            const y = mt3 * sourceY + 
                      3 * mt2 * t * controlPoint1Y + 
                      3 * mt * t2 * controlPoint2Y + 
                      t3 * targetY;
            
            positions.push({ x, y });
          }
          
          // Also add a position closer to the target but not at the very end
          // This is better than the default midpoint for back edges
          const t_nearTarget = 0.85;
          const mt_nearTarget = 1 - t_nearTarget;
          const mt2_nearTarget = mt_nearTarget * mt_nearTarget;
          const mt3_nearTarget = mt2_nearTarget * mt_nearTarget;
          const t2_nearTarget = t_nearTarget * t_nearTarget;
          const t3_nearTarget = t2_nearTarget * t_nearTarget;
          
          const nearTargetX = mt3_nearTarget * sourceX + 
                              3 * mt2_nearTarget * t_nearTarget * controlPoint1X + 
                              3 * mt_nearTarget * t2_nearTarget * controlPoint2X + 
                              t3_nearTarget * targetX;
          const nearTargetY = mt3_nearTarget * sourceY + 
                              3 * mt2_nearTarget * t_nearTarget * controlPoint1Y + 
                              3 * mt_nearTarget * t2_nearTarget * controlPoint2Y + 
                              t3_nearTarget * targetY;
          
          positions.push({ x: nearTargetX, y: nearTargetY });
        } else if (isDeviation) {
          // For quadratic bezier paths (deviations)
          for (const t of positions_t) {
            // Quadratic Bezier formula B(t) = (1-t)²P₀ + 2(1-t)tP₁ + t²P₂
            const mt = 1 - t;
            const mt2 = mt * mt;
            const t2 = t * t;
            
            const x = mt2 * sourceX + 2 * mt * t * controlPoint1X + t2 * targetX;
            const y = mt2 * sourceY + 2 * mt * t * controlPoint1Y + t2 * targetY;
            
            positions.push({ x, y });
          }
          
          // Also add the default position as a fallback
          positions.push({ 
            x: (sourceX + 2 * controlPoint1X + targetX) / 4,
            y: (sourceY + 2 * controlPoint1Y + targetY) / 4
          });
        } else {
          // For main paths and straight lines
          if (isStartEdge || isEndEdge) {
            // Linear interpolation for straight lines
            for (const t of positions_t) {
              const x = sourceX + t * (targetX - sourceX);
              const y = sourceY + t * (targetY - sourceY);
              positions.push({ x, y });
            }
          } else {
            // Quadratic interpolation for simple curves
            const midX = (sourceX + targetX) / 2;
            const midY = (sourceY + targetY) / 2;
            
            for (const t of positions_t) {
              // Quadratic Bezier formula with the midpoint as control
              const mt = 1 - t;
              const mt2 = mt * mt;
              const t2 = t * t;
              
              const x = mt2 * sourceX + 2 * mt * t * midX + t2 * targetX;
              const y = mt2 * sourceY + 2 * mt * t * midY + t2 * targetY;
              
              positions.push({ x, y });
            }
          }
          
          // Add default midpoint as a fallback
          positions.push({ 
            x: (sourceX + targetX) / 2, 
            y: (sourceY + targetY) / 2 
          });
        }
        
        return positions;
      };
      
      // Get potential positions
      const potentialPositions = generatePositions();
      
      // Try each position to find one without overlaps
      let foundNonOverlappingPosition = false;
      
      // Sort potential positions from highest frequency to lowest
      // We'll check more positions for important paths (higher counts)
      const positionsToCheck = edge.count > maxEdgeCount * 0.5 
        ? potentialPositions // Check all positions for important edges
        : potentialPositions.slice(0, 2); // Check fewer positions for less important edges
      
      for (const pos of positionsToCheck) {
        const pillRect = {
          x: pos.x - pillWidth/2,
          y: pos.y - pillHeight/2,
          width: pillWidth,
          height: pillHeight
        };
        
        // Check if this position overlaps with any existing pills
        const hasOverlap = pillPositions.some(existingPill => 
          doRectanglesOverlap(pillRect, existingPill)
        );
        
        if (!hasOverlap) {
          // Found a non-overlapping position
          pillX = pos.x;
          pillY = pos.y;
          foundNonOverlappingPosition = true;
          
          // Add this position to our tracking array
          pillPositions.push({
            ...pillRect,
            count: edge.count
          });
          
          break;
        }
      }
      
      // If no non-overlapping position was found, use the original calculation
      // but add a higher z-index for more important paths (higher counts)
      if (!foundNonOverlappingPosition) {
        if (isSelfLoop) {
          if (flowDirection === "top-to-bottom") {
            pillX = sourceX + loopSize;
            pillY = sourceY;
          } else {
            pillX = sourceX;
            pillY = sourceY + loopSize;
          }
        } else if (isBackEdge) {
          pillX = (sourceX + controlPoint1X + controlPoint2X + targetX) / 4;
          pillY = (sourceY + controlPoint1Y + controlPoint2Y + targetY) / 4;
        } else if (isDeviation) {
          pillX = (sourceX + 2 * controlPoint1X + targetX) / 4;
          pillY = (sourceY + 2 * controlPoint1Y + targetY) / 4;
        } else {
          pillX = (sourceX + targetX) / 2;
          pillY = (sourceY + targetY) / 2;
        }
        
        // Still track this position
        pillPositions.push({
          x: pillX - pillWidth/2,
          y: pillY - pillHeight/2,
          width: pillWidth,
          height: pillHeight,
          count: edge.count
        });
      }
      
      // Sort edges by count to ensure more important counts are drawn on top
      const zIndex = Math.max(1, Math.floor((edge.count / maxEdgeCount) * 10));
      
      edgesSvg += `
        <g transform="translate(${pillX - pillWidth/2}, ${pillY - pillHeight/2})">
          <rect x="0" y="0" width="${pillWidth}" height="${pillHeight}" rx="7" 
                fill="white" stroke="#cbd5e1" stroke-width="0.8" style="z-index: ${zIndex};" />
          <text x="${pillWidth/2}" y="${pillHeight/2 + 0.5}" 
                text-anchor="middle" dominant-baseline="middle" 
                font-size="8" font-weight="500" fill="#334155" style="z-index: ${zIndex + 1};">
            ${edge.count}
          </text>
        </g>
      `;
    });
    
    // Close defs
    svgDefs += `</defs>`;
    
    // Draw nodes
    let nodesSvg = "";
    map.nodes.forEach(node => {
      if (node.x === undefined || node.y === undefined) return;
      
      const { width, height } = calculateNodeSize(node, maxNodeCount);
      
      // CHANGE #2: Determine node color and border style (dashed for start/end)
      let nodeBorderColor;
      let borderStyle = "";
      
      if (node.type === 'start') {
        nodeBorderColor = "#84cc16"; // Green
        borderStyle = "stroke-dasharray=\"6,3\""; // Dashed border for start node
      } else if (node.type === 'end') {
        nodeBorderColor = "#ef4444"; // Red
        borderStyle = "stroke-dasharray=\"6,3\""; // Dashed border for end node
      } else {
        // For regular activities, get color from activity colors or use default blue
        const activityInfo = activityColors.find(a => a.activity === node.label);
        nodeBorderColor = activityInfo?.color || "#60a5fa";
      }
      
      // Node label with proper text wrapping if needed
      let displayLabel;
      if (node.type === 'start') {
        displayLabel = "Start";
      } else if (node.type === 'end') {
        displayLabel = "End";
      } else {
        displayLabel = node.label;
      }
      
      // CHANGE #1: Improve handling of long activity labels using foreignObject for proper text wrapping
      nodesSvg += `
        <g class="process-node" transform="translate(${node.x - width/2},${node.y - height/2})">
          <!-- Node card background -->
          <rect x="0" y="0" width="${width}" height="${height}" rx="4" 
                fill="white" stroke="${nodeBorderColor}" stroke-width="2" ${borderStyle} filter="url(#card-shadow)" />
          
          <!-- Node label with wrapping for long labels -->
          <foreignObject x="5" y="5" width="${width-10}" height="${height/2}">
            <div xmlns="http://www.w3.org/1999/xhtml" style="width: 100%; text-align: center; font-size: 13px; font-weight: 500; color: #334155; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-word;">
              ${displayLabel}
            </div>
          </foreignObject>
          
          <!-- Count inside the node -->
          <text x="${width/2}" y="${height/2 + 15}" 
                text-anchor="middle" font-size="12" fill="#64748b">
            ${node.count} ${countType === 'event' ? 'events' : 'cases'}
          </text>
        </g>
      `;
    });
    
    return `
      <svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" xmlns="http://www.w3.org/2000/svg">
        ${svgDefs}
        <g transform="scale(${zoom}) translate(${(svgWidth * 0.1 / zoom) + panOffset.x}, ${(svgHeight * 0.1 / zoom) + panOffset.y})">
          <rect x="0" y="0" width="${svgWidth * 0.8 / zoom}" height="${svgHeight * 0.8 / zoom}" fill="transparent" />
          ${edgesSvg}
          ${nodesSvg}
        </g>
      </svg>
    `;
  };
  
  // Position nodes using topological sort and frequency-based layout
  const positionNodesTopological = (map: ExtendedProcessMap, direction: FlowDirection): ExtendedProcessMap => {
    const { nodes, edges } = map;
    const nodesClone = structuredClone(nodes);
    
    // Create adjacency list
    const adjacencyList: Record<string, string[]> = {};
    edges.forEach(edge => {
      if (!adjacencyList[edge.source]) {
        adjacencyList[edge.source] = [];
      }
      adjacencyList[edge.source].push(edge.target);
    });
    
    // Find start and end nodes
    const startNode = nodesClone.find(node => node.type === 'start');
    const endNode = nodesClone.find(node => node.type === 'end');
    
    if (!startNode || !endNode) return map;
    
    // Perform topological sort
    const visited = new Set<string>();
    const temporaryVisited = new Set<string>();
    const topologicalOrder: string[] = [];
    
    function dfs(nodeId: string) {
      if (temporaryVisited.has(nodeId)) return; // Cycle detected, skip
      if (visited.has(nodeId)) return;
      
      temporaryVisited.add(nodeId);
      
      const neighbors = adjacencyList[nodeId] || [];
      for (const neighborId of neighbors) {
        dfs(neighborId);
      }
      
      temporaryVisited.delete(nodeId);
      visited.add(nodeId);
      topologicalOrder.unshift(nodeId);
    }
    
    // Start DFS from all nodes to handle disconnected graph
    nodesClone.forEach(node => {
      if (!visited.has(node.id)) {
        dfs(node.id);
      }
    });
    
    // Assign topological levels
    const topologicalLevels: Record<string, number> = {};
    topologicalOrder.forEach((nodeId, index) => {
      topologicalLevels[nodeId] = index;
      
      // Update the node object with its level
      const node = nodesClone.find(n => n.id === nodeId);
      if (node) {
        node.topologicalLevel = index;
      }
    });
    
    // Identify loops in the process (edges that go backwards in the topological ordering)
    const backEdges: ExtendedProcessEdge[] = [];
    edges.forEach(edge => {
      const sourceLevel = topologicalLevels[edge.source] || 0;
      const targetLevel = topologicalLevels[edge.target] || 0;
      
      // If target is at the same level or earlier in the topological sort
      if (targetLevel <= sourceLevel) {
        backEdges.push(edge);
      }
    });
    
    // Group nodes by their topological level
    const nodesByLevel: Record<number, ExtendedProcessNode[]> = {};
    nodesClone.forEach(node => {
      const level = node.topologicalLevel !== undefined ? node.topologicalLevel : 0;
      if (!nodesByLevel[level]) {
        nodesByLevel[level] = [];
      }
      nodesByLevel[level].push(node);
    });
    
    // Calculate maximum level
    const maxLevel = Object.keys(nodesByLevel).length > 0 
      ? Math.max(...Object.keys(nodesByLevel).map(k => parseInt(k)))
      : 0;
    
    // Find the main path (highest frequency path) through the process
    // Get all paths from start to end
    type Path = {
      nodes: string[];
      totalCount: number;
    };
    
    const findPaths = (currentNode: string, endNode: string, currentPath: string[] = [], pathsFound: Path[] = []): Path[] => {
      // Add current node to path
      currentPath = [...currentPath, currentNode];
      
      // If we reached the end node, we found a path
      if (currentNode === endNode) {
        // Calculate total count for this path (use the minimum edge count along the path)
        let minCount = Infinity;
        for (let i = 0; i < currentPath.length - 1; i++) {
          const edge = edges.find(e => e.source === currentPath[i] && e.target === currentPath[i + 1]);
          if (edge && edge.count < minCount) {
            minCount = edge.count;
          }
        }
        
        pathsFound.push({
          nodes: [...currentPath],
          totalCount: minCount === Infinity ? 0 : minCount
        });
        return pathsFound;
      }
      
      // Explore neighbors
      const neighbors = adjacencyList[currentNode] || [];
      for (const neighbor of neighbors) {
        // Avoid cycles in the path
        if (!currentPath.includes(neighbor)) {
          findPaths(neighbor, endNode, currentPath, pathsFound);
        }
      }
      
      return pathsFound;
    };
    
    const allPaths = findPaths(startNode.id, endNode.id);
    // Sort paths by frequency (highest first)
    allPaths.sort((a, b) => b.totalCount - a.totalCount);
    
    // The main path is the highest frequency path
    const mainPath = allPaths.length > 0 ? allPaths[0].nodes : [];
    
    // Mark edges as main path or deviation
    const edgesWithInfo = edges.map(edge => {
      // Check if edge is on the main path
      const isOnMainPath = mainPath.includes(edge.source) && 
                          mainPath.includes(edge.target) && 
                          mainPath.indexOf(edge.target) === mainPath.indexOf(edge.source) + 1;
      
      // Check if edge is a back edge (loop)
      const isBackEdge = backEdges.some(be => be.id === edge.id);
      
      // Calculate deviation score (how far from the main frequency)
      const highestFreqEdge = edges.reduce((max, e) => e.count > max.count ? e : max, edges[0]);
      const deviationScore = highestFreqEdge.count > 0 ? 1 - (edge.count / highestFreqEdge.count) : 0;
      
      return {
        ...edge,
        isDeviation: !isOnMainPath && !isBackEdge,
        isBackEdge,
        deviationScore
      };
    });
    
    // Calculate offsets for activities based on their relationship to the main path
    const calculateHorizontalOffset = (node: ExtendedProcessNode, nodesAtLevel: ExtendedProcessNode[]): number => {
      if (node.type === 'start' || node.type === 'end') {
        return 0; // Start and end nodes stay centered
      }
      
      // Check if node is on the main path
      const isOnMainPath = mainPath.includes(node.id);
      
      if (isOnMainPath) {
        return 0; // Main path nodes stay centered
      }
      
      // Calculate direction and magnitude of offset based on frequency and position
      // Less frequent nodes move further from center
      const maxFrequency = Math.max(...nodesAtLevel.map(n => n.count));
      const frequencyRatio = node.count / maxFrequency;
      
      // Sort nodes at this level by frequency to determine left/right placement
      const sortedNodes = [...nodesAtLevel]
        .filter(n => !mainPath.includes(n.id)) // Only consider non-main-path nodes for sorting
        .sort((a, b) => b.count - a.count);
      
      const nodeIndex = sortedNodes.indexOf(node);
      
      // Calculate offset magnitude - with larger offsets for more pronounced deviation angles
      const offsetMagnitude = 2.5 + (1 - frequencyRatio) * 3; // Increased baseline offset
      
      // Place alternating nodes to left and right
      const side = nodeIndex % 2 === 0 ? 1 : -1;
      
      // Scale offset by node index to spread nodes out
      const indexScale = 1 + (nodeIndex / Math.max(sortedNodes.length, 1) * 0.5);
      
      return side * offsetMagnitude * indexScale;
    };
    
    // Position nodes based on their topological levels and frequency
    // Add more spacing between levels - 1.5x card height (approx 60px)
    // Base spacing calculation
    const nodeHeight = 40; // Base node height
    const levelSpacingMultiplier = 2.2; // Increased from default for more spacing (1.5x card height + extra for counts)
    
    const levelSpacing = direction === "top-to-bottom" 
      ? dimensions.height * 0.6 / (maxLevel + 1) + nodeHeight * levelSpacingMultiplier
      : dimensions.width * 0.6 / (maxLevel + 1) + nodeHeight * levelSpacingMultiplier;
    
    Object.entries(nodesByLevel).forEach(([levelStr, levelNodes]) => {
      const level = parseInt(levelStr);
      const nodesCount = levelNodes.length;
      
      if (direction === "top-to-bottom") {
        // For top-to-bottom layout
        const centerX = dimensions.width * 0.4;
        const yPosition = level * levelSpacing + 100; // More vertical spacing
        
        // First position main path nodes in the center
        const mainPathNodesAtLevel = levelNodes.filter(node => mainPath.includes(node.id));
        mainPathNodesAtLevel.forEach(node => {
          node.x = centerX;
          node.y = yPosition;
        });
        
        // Then position non-main-path nodes with offsets
        const otherNodesAtLevel = levelNodes.filter(node => !mainPath.includes(node.id));
        otherNodesAtLevel.forEach((node, index) => {
          const xSpacing = dimensions.width * 0.6 / Math.max(nodesCount, 4); // Ensure minimum spacing
          
          // Calculate horizontal offset based on frequency and path relationship
          const horizontalOffset = calculateHorizontalOffset(node, levelNodes) * xSpacing;
          
          // Apply the offset to position
          const xPosition = centerX + horizontalOffset;
          
          // Special case for start and end nodes
          if (node.type === 'start') {
            node.x = centerX;
            node.y = 100;
          } else if (node.type === 'end') {
            node.x = centerX;
            node.y = (maxLevel + 1) * levelSpacing + 100;
          } else {
            node.x = xPosition;
            node.y = yPosition;
          }
        });
      } else {
        // For left-to-right layout
        const centerY = dimensions.height * 0.4;
        const xPosition = level * levelSpacing + 100; // More horizontal spacing
        
        // First position main path nodes in the center
        const mainPathNodesAtLevel = levelNodes.filter(node => mainPath.includes(node.id));
        mainPathNodesAtLevel.forEach(node => {
          node.x = xPosition;
          node.y = centerY;
        });
        
        // Then position non-main-path nodes with offsets
        const otherNodesAtLevel = levelNodes.filter(node => !mainPath.includes(node.id));
        otherNodesAtLevel.forEach((node, index) => {
          const ySpacing = dimensions.height * 0.6 / Math.max(nodesCount, 4); // Ensure minimum spacing
          
          // Calculate vertical offset based on frequency and path relationship
          const verticalOffset = calculateHorizontalOffset(node, levelNodes) * ySpacing;
          
          // Apply the offset to position
          const yPosition = centerY + verticalOffset;
          
          // Special case for start and end nodes
          if (node.type === 'start') {
            node.x = 100;
            node.y = centerY;
          } else if (node.type === 'end') {
            node.x = (maxLevel + 1) * levelSpacing + 100;
            node.y = centerY;
          } else {
            node.x = xPosition;
            node.y = yPosition;
          }
        });
      }
    });
    
    return { 
      nodes: nodesClone, 
      edges: edgesWithInfo
    };
  };
  
  // Update when countType changes to recalculate the max threshold
  useEffect(() => {
    if (originalMap) {
      // Recalculate max path count based on the current count type
      const maxCount = Math.max(...originalMap.edges.map(edge => 
        countType === 'event' ? edge.eventCount : edge.caseCount
      ));
      setMaxPathCount(maxCount);
      
      // Reset threshold to 0 when switching count type
      setPathThreshold(0);
    }
  }, [countType, originalMap]);
  
  // Update dimensions on window resize
  useEffect(() => {
    const updateDimensions = () => {
      const container = document.getElementById("process-map-container");
      if (container) {
        setDimensions({
          width: container.clientWidth,
          height: container.clientHeight,
        });
      }
    };
    
    updateDimensions();
    window.addEventListener("resize", updateDimensions);
    
    return () => {
      window.removeEventListener("resize", updateDimensions);
    };
  }, []);
  
  // Handle zoom in
  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 0.2, 2));
  };
  
  // Handle zoom out
  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 0.2, 0.5));
  };
  
  // Reset zoom and pan
  const handleReset = () => {
    // First reset zoom and pan to default values
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
    
    // This setTimeout allows the map to be redrawn before we try to fit it in view
    setTimeout(() => {
      const container = document.getElementById("process-map-container");
      const mapSvg = container?.querySelector("svg");
      
      if (!container || !mapSvg || !processMap?.nodes.length) return;
      
      // Get dimensions
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      
      // Find the bounds of all nodes to determine map size
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      
      processMap.nodes.forEach(node => {
        if (node.x === undefined || node.y === undefined) return;
        
        // Consider node dimensions (approximate based on calculateNodeSize)
        const nodeSize = 150; // Approximate max node width
        
        minX = Math.min(minX, node.x - nodeSize/2);
        maxX = Math.max(maxX, node.x + nodeSize/2);
        minY = Math.min(minY, node.y - nodeSize/2);
        maxY = Math.max(maxY, node.y + nodeSize/2);
      });
      
      // Calculate required scale to fit everything
      if (minX !== Infinity && maxX !== -Infinity && minY !== Infinity && maxY !== -Infinity) {
        const mapWidth = maxX - minX + 100; // Add margin
        const mapHeight = maxY - minY + 100; // Add margin
        
        // Calculate optimal zoom level to fit entire map
        const widthRatio = containerWidth / mapWidth;
        const heightRatio = containerHeight / mapHeight;
        const optimalZoom = Math.min(widthRatio, heightRatio) * 0.8; // 80% to leave some margin
        
        // Calculate center position
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        
        // Set new values for centered view
        setZoom(Math.min(Math.max(0.5, optimalZoom), 2)); // Limit zoom between 0.5 and 2
        setPanOffset({
          x: (containerWidth / 2 / optimalZoom) - centerX,
          y: (containerHeight / 2 / optimalZoom) - centerY
        });
      }
    }, 50);
  };
  
  // Handle direction change
  const handleDirectionChange = (value: string) => {
    setFlowDirection(value as FlowDirection);
  };
  
  // Download SVG
  const downloadSvg = () => {
    if (!svgContent) return;
    
    const blob = new Blob([svgContent], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    const countTypeStr = countType === 'event' ? 'event_count' : 'case_count';
    link.download = `process_map_${countTypeStr}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
  };
  
  // Toggle variant selection
  const toggleVariant = (variantId: number) => {
    setSelectedVariants(prev => 
      prev.includes(variantId)
        ? prev.filter(id => id !== variantId)
        : [...prev, variantId]
    );
  };
  
  // Toggle activity selection
  const toggleActivity = (activity: string) => {
    setSelectedActivities(prev => 
      prev.includes(activity)
        ? prev.filter(a => a !== activity)
        : [...prev, activity]
    );
  };
  
  // Select top N variants
  const selectTopVariants = (count: number) => {
    const topIds = variants.slice(0, count).map(v => v.id);
    setSelectedVariants(topIds);
  };
  
  // Select all activities
  const selectAllActivities = () => {
    setSelectedActivities(activityColors.map(a => a.activity));
  };
  
  // Clear all activities
  const clearAllActivities = () => {
    setSelectedActivities([]);
  };
  
  // Get activities sorted by count
  const sortedActivities = useMemo(() => {
    if (!originalMap) return [];
    
    return originalMap.nodes
      .filter(node => node.type === 'activity')
      .sort((a, b) => {
        // Sort by the current count type
        const aCount = countType === 'event' ? a.eventCount : a.caseCount;
        const bCount = countType === 'event' ? b.eventCount : b.caseCount;
        return bCount - aCount;
      });
  }, [originalMap, countType]);
  
  // Handle count type change
  const handleCountTypeChange = (value: string) => {
    setCountType(value as CountType);
  };
  
  // Center the map
  const centerMap = () => {
    setPanOffset({ x: 0, y: 0 });
  };
  
  // Toggle cluster selection
  const toggleCluster = (clusterId: number) => {
    const cluster = clusters.find(c => c.id === clusterId);
    if (!cluster) return;
    
    // Check if we're selecting or deselecting the cluster
    const isSelecting = !selectedClusters.includes(clusterId);
    
    // Update selected clusters
    setSelectedClusters(prev => 
      isSelecting
        ? [...prev, clusterId]
        : prev.filter(id => id !== clusterId)
    );
    
    // Update variants based on cluster selection/deselection
    if (isSelecting) {
      // When selecting a cluster, add all its variants to selectedVariants if not already there
      setSelectedVariants(prev => {
        const newVariants = [...prev];
        cluster.variants.forEach(variantId => {
          if (!newVariants.includes(variantId)) {
            newVariants.push(variantId);
          }
        });
        return newVariants;
      });
    } else {
      // When deselecting a cluster, remove its variants from selectedVariants only if they
      // don't belong to any other selected cluster
      setSelectedVariants(prev => {
        // First, collect all variants from still-selected clusters
        const variantsInOtherClusters = new Set<number>();
        
        clusters
          .filter(c => c.id !== clusterId && selectedClusters.includes(c.id))
          .forEach(c => {
            c.variants.forEach(variantId => {
              variantsInOtherClusters.add(variantId);
            });
          });
        
        // Keep variants that are either manually selected (not part of this cluster)
        // or are part of other selected clusters
        return prev.filter(variantId => 
          !cluster.variants.includes(variantId) || variantsInOtherClusters.has(variantId)
        );
      });
    }
  };
  
  // Select all clusters
  const selectAllClusters = () => {
    const allClusterIds = clusters.map(c => c.id);
    setSelectedClusters(allClusterIds);
    
    // Collect all variants from all clusters
    const variantsFromClusters = new Set<number>();
    clusters.forEach(cluster => {
      cluster.variants.forEach(variantId => {
        variantsFromClusters.add(variantId);
      });
    });
    
    // Add all cluster variants to the selectedVariants
    setSelectedVariants(prev => {
      const newVariants = [...prev];
      variantsFromClusters.forEach(variantId => {
        if (!newVariants.includes(variantId)) {
          newVariants.push(variantId);
        }
      });
      return newVariants;
    });
  };
  
  // Clear all clusters
  const clearAllClusters = () => {
    setSelectedClusters([]);
    
    // Collect all variants that belong to any cluster
    const clusterVariantIds = new Set<number>();
    clusters.forEach(cluster => {
      cluster.variants.forEach(variantId => {
        clusterVariantIds.add(variantId);
      });
    });
    
    // Remove all cluster variants from the selected variants
    setSelectedVariants(prev => 
      prev.filter(variantId => !clusterVariantIds.has(variantId))
    );
  };
  
  // Handle number of clusters change
  const handleNumClustersChange = (value: number[]) => {
    setNumClusters(value[0]);
  };
  
  // Render variant path badges (similar to VariantClusters component)
  const renderVariantPath = (variantId: number) => {
    const variant = variants.find(v => v.id === variantId);
    if (!variant) return null;
    
    return (
      <div className="flex flex-wrap gap-1">
        {variant.path.map((activity, index) => {
          const activityInfo = activityColors.find(ac => ac.activity === activity);
          return (
            <Badge
              key={`${variantId}-${index}`}
              className="h-4 px-1"
              style={{ 
                backgroundColor: activityInfo?.color || "#888",
                color: "white" 
              }}
              title={activity}
            >
              {activityInfo?.abbreviation || activity.substring(0, 3)}
            </Badge>
          );
        })}
      </div>
    );
  };
  
  // Add the function to calculate average case duration
  // Place this near other utility functions in the component
  const calculateAvgDuration = () => {
    const caseDurations: Record<string, { start: Date | null, end: Date | null }> = {};
    
    // Group events by case and find start/end times
    eventLog.forEach(event => {
      if (!caseDurations[event.caseId]) {
        caseDurations[event.caseId] = { start: null, end: null };
      }
      
      const eventDate = new Date(event.timestamp);
      if (!caseDurations[event.caseId].start || eventDate < caseDurations[event.caseId].start!) {
        caseDurations[event.caseId].start = eventDate;
      }
      if (!caseDurations[event.caseId].end || eventDate > caseDurations[event.caseId].end!) {
        caseDurations[event.caseId].end = eventDate;
      }
    });
    
    // Calculate durations in milliseconds
    const durations = Object.values(caseDurations)
      .filter(d => d.start && d.end)
      .map(d => d.end!.getTime() - d.start!.getTime());
    
    if (durations.length === 0) return "0d 0h";
    
    // Calculate average
    const avgDurationMs = durations.reduce((sum, d) => sum + d, 0) / durations.length;
    
    // Convert to days and hours
    const days = Math.floor(avgDurationMs / (24 * 60 * 60 * 1000));
    const hours = Math.floor((avgDurationMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    
    return `${days}d ${hours}h`;
  };
  
  // Function to calculate rework percentage
  const calculateReworkPercentage = () => {
    // Count activities that are repeated within the same case
    const caseActivities: Record<string, string[]> = {};
    eventLog.forEach(event => {
      if (!caseActivities[event.caseId]) {
        caseActivities[event.caseId] = [];
      }
      caseActivities[event.caseId].push(event.activity);
    });
    
    let totalActivities = 0;
    let reworkActivities = 0;
    
    Object.values(caseActivities).forEach(activities => {
      totalActivities += activities.length;
      
      // Count repeated activities (rework)
      const activityCounts: Record<string, number> = {};
      activities.forEach(activity => {
        activityCounts[activity] = (activityCounts[activity] || 0) + 1;
      });
      
      // Sum up all activities that occurred more than once (the extra occurrences)
      Object.values(activityCounts).forEach(count => {
        if (count > 1) {
          reworkActivities += (count - 1);
        }
      });
    });
    
    if (totalActivities === 0) return "0.0%";
    
    return `${((reworkActivities / totalActivities) * 100).toFixed(1)}%`;
  };
  
  // Check if a variant is part of a selected cluster
  const isVariantInSelectedCluster = useMemo(() => {
    // If no clusters are selected, return false for all variants
    if (selectedClusters.length === 0) {
      return (variantId: number) => false;
    }
    
    // Build a map of variant IDs to clusters they belong to
    const variantToClusterMap = new Map<number, Set<number>>();
    
    clusters.forEach(cluster => {
      cluster.variants.forEach(variantId => {
        if (!variantToClusterMap.has(variantId)) {
          variantToClusterMap.set(variantId, new Set());
        }
        variantToClusterMap.get(variantId)?.add(cluster.id);
      });
    });
    
    // Return a function that checks if the variant belongs to any selected cluster
    return (variantId: number) => {
      const clusterIds = variantToClusterMap.get(variantId);
      if (!clusterIds) return false;
      
      return Array.from(clusterIds).some(clusterId => selectedClusters.includes(clusterId));
    };
  }, [clusters, selectedClusters]);
  
  return (
    <Card className="flex-1 shadow-md overflow-hidden animate-fade-in flex h-[calc(100vh-10rem)] flex-col md:flex-row">
      {/* Left Sidebar for Filters */}
      <div className="w-full md:w-72 lg:w-80 border-b md:border-b-0 md:border-r p-4 flex flex-col gap-3 overflow-y-auto max-h-[300px] md:max-h-none md:h-full">
        <div>
          <CardTitle>Process Map</CardTitle>
          <CardDescription className="mt-1">
            Visual representation of your process flow
          </CardDescription>
        </div>
        
        {/* Count Type Selector */}
        <div className="space-y-1">
          <h3 className="text-sm font-medium">Count Type</h3>
          <Select
            value={countType}
            onValueChange={handleCountTypeChange}
          >
            <SelectTrigger className="w-full">
              <div className="flex items-center gap-2">
                <BarChart className="h-4 w-4" />
                <span>{countType === 'event' ? 'Event Count' : 'Case Count'}</span>
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="event" className="flex items-center gap-2">
                <BarChart className="h-4 w-4" />
                <span>Event Count</span>
              </SelectItem>
              <SelectItem value="case" className="flex items-center gap-2">
                <BarChart className="h-4 w-4" />
                <span>Case Count</span>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        
        {/* Flow Direction */}
        <div className="space-y-1">
          <h3 className="text-sm font-medium">Flow Direction</h3>
          <Select
            value={flowDirection}
            onValueChange={handleDirectionChange}
          >
            <SelectTrigger className="w-full">
              <div className="flex items-center gap-2">
                {flowDirection === "top-to-bottom" ? (
                  <ArrowDownIcon className="h-4 w-4" />
                ) : (
                  <ArrowRightIcon className="h-4 w-4" />
                )}
                <span>{flowDirection === "top-to-bottom" ? "Top to Bottom" : "Left to Right"}</span>
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="top-to-bottom" className="flex items-center gap-2">
                <ArrowDownIcon className="h-4 w-4" />
                <span>Top to Bottom</span>
              </SelectItem>
              <SelectItem value="left-to-right" className="flex items-center gap-2">
                <ArrowRightIcon className="h-4 w-4" />
                <span>Left to Right</span>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        
        {/* Variant Filter */}
        <div className="space-y-1">
          <h3 className="text-sm font-medium">Variants</h3>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="flex items-center gap-1.5 w-full justify-between">
                <div className="flex items-center gap-1.5">
                  <LayersIcon className="h-4 w-4 flex-shrink-0" />
                  <span>Variant Filter</span>
                </div>
                <span className="text-xs text-muted-foreground">{selectedVariants.length} selected</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4" side="right">
              <h3 className="font-medium mb-2">Variant Filter</h3>
              <div className="flex justify-between mb-2">
                <Button variant="outline" size="sm" onClick={() => selectTopVariants(10)}>Top 10</Button>
                <Button variant="outline" size="sm" onClick={() => selectTopVariants(variants.length)}>All</Button>
                <Button variant="outline" size="sm" onClick={() => setSelectedVariants([])}>None</Button>
              </div>
              <Separator className="my-3" />
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                {variants.map((variant) => (
                  <div key={variant.id} className="flex items-start gap-2">
                    <Checkbox 
                      id={`variant-${variant.id}`}
                      checked={selectedVariants.includes(variant.id)}
                      onCheckedChange={() => toggleVariant(variant.id)}
                      className={isVariantInSelectedCluster(variant.id) ? "border-primary" : ""}
                    />
                    <div className="flex flex-col">
                      <Label 
                        htmlFor={`variant-${variant.id}`}
                        className={`text-sm cursor-pointer ${
                          isVariantInSelectedCluster(variant.id) ? "font-medium" : ""
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span>{`Variant ${variant.id + 1}`}</span>
                          <span className="text-muted-foreground">({variant.count})</span>
                          {isVariantInSelectedCluster(variant.id) && (
                            <Badge variant="outline" className="h-5 px-1.5 text-xs border-primary text-primary">
                              Clustered
                            </Badge>
                          )}
                        </div>
                      </Label>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {renderVariantPath(variant.id)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
        
        {/* Cluster Filter */}
        <div className="space-y-1">
          <h3 className="text-sm font-medium">Clusters</h3>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="flex items-center gap-1.5 w-full justify-between" title="Filter by variant clusters">
                <div className="flex items-center gap-1.5">
                  <GroupIcon className="h-4 w-4 flex-shrink-0" />
                  <span>Cluster Filter</span>
                </div>
                <span className="text-xs text-muted-foreground">{selectedClusters.length} selected</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4" side="right">
              <h3 className="font-medium mb-2">Variant Cluster Filter</h3>
              <p className="text-xs text-muted-foreground mb-3">
                Filter the process map by groups of similar variants. Selecting a cluster includes all variants within it.
              </p>
              <div className="flex justify-between mb-2">
                <Button variant="outline" size="sm" onClick={selectAllClusters}>All</Button>
                <Button variant="outline" size="sm" onClick={clearAllClusters}>None</Button>
              </div>
              <div className="mb-4 space-y-2">
                <h4 className="text-sm">Number of Clusters: {numClusters}</h4>
                <Slider
                  value={[numClusters]}
                  max={15}
                  min={2}
                  step={1}
                  onValueChange={handleNumClustersChange}
                />
              </div>
              <Separator className="my-3" />
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                {clusters.map((cluster) => (
                  <div key={cluster.id} className="flex items-start gap-2">
                    <Checkbox 
                      id={`cluster-${cluster.id}`}
                      checked={selectedClusters.includes(cluster.id)}
                      onCheckedChange={() => toggleCluster(cluster.id)}
                    />
                    <div className="flex flex-col">
                      <Label 
                        htmlFor={`cluster-${cluster.id}`}
                        className="text-sm font-medium leading-none cursor-pointer"
                      >
                        Cluster {cluster.id} ({cluster.count} cases, {cluster.percentage.toFixed(1)}%)
                      </Label>
                      <div className="mt-1 space-y-1">
                        {cluster.variants.slice(0, 2).map(variantId => (
                          <div key={variantId} className="flex items-center gap-1 text-xs">
                            <span className="text-muted-foreground">V{variantId}:</span>
                            {renderVariantPath(variantId)}
                          </div>
                        ))}
                        {cluster.variants.length > 2 && (
                          <div className="text-xs text-muted-foreground">
                            + {cluster.variants.length - 2} more variants
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
        
        {/* Activity Filter */}
        <div className="space-y-1">
          <h3 className="text-sm font-medium">Activities</h3>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="flex items-center gap-1.5 w-full justify-between">
                <div className="flex items-center gap-1.5">
                  <FilterIcon className="h-4 w-4 flex-shrink-0" />
                  <span>Activity Filter</span>
                </div>
                <span className="text-xs text-muted-foreground">{selectedActivities.length} selected</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4" side="right">
              <h3 className="font-medium mb-2">Activity Filter</h3>
              <div className="flex justify-between mb-2">
                <Button variant="outline" size="sm" onClick={selectAllActivities}>All</Button>
                <Button variant="outline" size="sm" onClick={clearAllActivities}>None</Button>
              </div>
              <Separator className="my-3" />
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                {sortedActivities.map((node) => (
                  <div key={node.id} className="flex items-center gap-2">
                    <Checkbox 
                      id={`activity-${node.id}`}
                      checked={selectedActivities.includes(node.id)}
                      onCheckedChange={() => toggleActivity(node.id)}
                    />
                    <Label 
                      htmlFor={`activity-${node.id}`}
                      className="flex items-center gap-2 text-sm cursor-pointer"
                    >
                      <div 
                        className="w-3 h-3 rounded-sm" 
                        style={{ 
                          backgroundColor: activityColors.find(ac => ac.activity === node.id)?.color || "#3b82f6" 
                        }} 
                      />
                      <span>{node.label}</span>
                      <span className="text-muted-foreground">({node.count})</span>
                    </Label>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
        
        {/* Path Filter */}
        <div className="space-y-1">
          <h3 className="text-sm font-medium">Path Threshold</h3>
          <div className="p-3 border rounded-md space-y-3 bg-white">
            <Slider
              value={[pathThreshold]}
              max={maxPathCount}
              step={1}
              onValueChange={(value) => setPathThreshold(value[0])}
            />
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Min: 0</span>
              <span>Current: {pathThreshold}</span>
              <span>Max: {maxPathCount}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Only show paths with {pathThreshold} or more {countType === 'event' ? 'events' : 'cases'}
            </p>
          </div>
        </div>
      </div>
      
      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Condensed Metrics Bar */}
        {!loading && processMap?.nodes.length > 0 && (
          <div className="px-3 py-2 border-b bg-muted/20">
            <div className="flex items-center justify-center mb-1">
              <span className="text-xs font-medium text-muted-foreground bg-background/60 px-2 py-0.5 rounded-sm">
                Overall Dataset Metrics (Not Filtered)
              </span>
            </div>
            <div className="flex flex-wrap gap-3 justify-center items-center">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-blue-50 border border-blue-100">
                <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center">
                  <FileTextIcon className="w-3.5 h-3.5 text-blue-500" />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Total Cases</div>
                  <div className="font-semibold text-sm">{originalMap?.nodes.find(n => n.id === 'start')?.caseCount || 0}</div>
                </div>
              </div>
              
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-green-50 border border-green-100">
                <div className="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center">
                  <BarChart className="w-3.5 h-3.5 text-green-500" />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Total Events</div>
                  <div className="font-semibold text-sm">{eventLog.length}</div>
                </div>
              </div>
              
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-purple-50 border border-purple-100">
                <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center">
                  <ZoomInIcon className="w-3.5 h-3.5 text-purple-500" />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Avg. Duration</div>
                  <div className="font-semibold text-sm">{calculateAvgDuration()}</div>
                </div>
              </div>
              
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-amber-50 border border-amber-100">
                <div className="w-6 h-6 rounded-full bg-amber-100 flex items-center justify-center">
                  <LayersIcon className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Variants</div>
                  <div className="font-semibold text-sm">{variants.length}</div>
                </div>
              </div>
              
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-red-50 border border-red-100">
                <div className="w-6 h-6 rounded-full bg-red-100 flex items-center justify-center">
                  <RefreshCwIcon className="w-3.5 h-3.5 text-red-500" />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Rework %</div>
                  <div className="font-semibold text-sm">{calculateReworkPercentage()}</div>
                </div>
              </div>
            </div>
          </div>
        )}
        
        <div className="p-2 flex justify-end gap-2 border-b">
          {/* Zoom Controls */}
          <Button variant="outline" size="icon" onClick={handleZoomOut} title="Zoom out">
            <ZoomOutIcon className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={handleZoomIn} title="Zoom in">
            <ZoomInIcon className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={handleReset} title="Fit to view">
            <MaximizeIcon className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={downloadSvg} title="Download SVG">
            <DownloadIcon className="h-4 w-4" />
          </Button>
        </div>
        
        <div 
          id="process-map-container"
          className="w-full flex-1 overflow-hidden flex items-center justify-center"
          style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onWheel={handleMouseWheel}
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="loading-spinner mb-4">
                <div></div>
                <div></div>
                <div></div>
                <div></div>
                <div></div>
              </div>
              <p className="text-muted-foreground">Generating process map...</p>
            </div>
          ) : processMap?.nodes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <p>No nodes to display with current filters.</p>
              <Button variant="outline" className="mt-4" onClick={() => {
                selectAllActivities();
                selectTopVariants(variants.length);
                setPathThreshold(0);
              }}>
                Reset Filters
              </Button>
            </div>
          ) : (
            <div 
              className="w-full h-full overflow-hidden" 
              dangerouslySetInnerHTML={{ __html: svgContent }}
            />
          )}
        </div>
      </div>
    </Card>
  );
};

export default ProcessMap;
